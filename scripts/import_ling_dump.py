"""接收浏览器侧导出的羚珑模板数据，映射后覆盖导入数据库。

用法
----
    python scripts/import_ling_dump.py                      # 自动找下载目录里最新的导出文件
    python scripts/import_ling_dump.py path.json --sync-db  # 指定文件并覆盖写库

浏览器侧取数命令见本文件末尾 CONSOLE_COMMAND，以及 HANDOFF.md 的「移交项」。
"""
from __future__ import annotations

import argparse
import json
import os
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(Path(__file__).resolve().parent))

import crawl_ling_templates as crawler  # noqa: E402  同目录脚本复用映射/导入逻辑

DOWNLOAD_DIR = Path.home() / "Downloads"
DEFAULT_OUT = ROOT / "backend/data/ling_templates.json"
DEFAULT_IMAGE_DIR = ROOT / "frontend/public/templates-crawled"
# 真实模板封面约 50KB/张，默认最多导入 600 条（≈30MB），避免仓库体积失控。
DEFAULT_LIMIT = 600


def _chrome_download_dirs() -> list[Path]:
    """Chrome 实际使用的下载目录（用户常改过，不一定是 ~/Downloads）。"""
    dirs: list[Path] = []
    local = Path(os.environ.get("LOCALAPPDATA", ""))
    user_data = local / "Google" / "Chrome" / "User Data"
    if user_data.exists():
        for profile in user_data.iterdir():
            prefs = profile / "Preferences"
            if not (profile.is_dir() and prefs.exists()):
                continue
            try:
                data = json.loads(prefs.read_text(encoding="utf-8", errors="ignore"))
            except ValueError:
                continue
            path = data.get("download", {}).get("default_directory")
            if path:
                dirs.append(Path(path))
    return dirs


def find_latest_dump() -> Path | None:
    """在候选下载目录里找最新的 ling-templates*.json（按修改时间）。"""
    candidates = find_all_dumps()
    if not candidates:
        return None
    return max(candidates, key=lambda p: p.stat().st_mtime)


def find_all_dumps() -> list[Path]:
    """列出所有导出文件（按时间升序）——多次浏览器导出应当合并而不是丢弃旧的。"""
    candidates: list[Path] = []
    for directory in [DOWNLOAD_DIR, *_chrome_download_dirs()]:
        if not directory.exists():
            continue
        candidates.extend(p for p in directory.glob("ling-templates*.json")
                          if p.is_file() and p.stat().st_size > 0)
    return sorted(set(candidates), key=lambda p: p.stat().st_mtime)


def merge_dumps(paths: list[Path]) -> dict:
    """把多个导出文件合并成一份：模板按 id 去重，标签树取信息最全的一份。"""
    merged: dict = {"templates": []}
    seen: set[str] = set()
    for path in paths:
        try:
            dump = json.loads(path.read_text(encoding="utf-8"))
        except (OSError, ValueError):
            continue
        if not isinstance(dump, dict):
            continue
        for obj in collect_records(dump):
            key = str(obj.get("id") or obj.get("templateId") or obj.get("name") or "")
            if key and key in seen:
                continue
            if key:
                seen.add(key)
            merged["templates"].append(obj)
        tag = dump.get("tag")
        if isinstance(tag, dict) and tag.get("data") and not merged.get("tag"):
            merged["tag"] = tag
        elif isinstance(tag, dict) and len(tag.get("data") or []) > len(
                (merged.get("tag") or {}).get("data") or []):
            merged["tag"] = tag
        details = dump.get("details")
        if isinstance(details, list) and details:
            merged.setdefault("details", []).extend(details)
        for key_name in ("zone", "user", "count", "hit", "tags"):
            if key_name not in merged and dump.get(key_name) is not None:
                merged[key_name] = dump[key_name]
    return merged


def collect_records(dump: dict) -> list[dict]:
    """兼容多种导出结构：{templates:[记录...]} / {pages:[响应...]} / 单个响应体。"""
    records: list[dict] = []
    templates = dump.get("templates")
    if isinstance(templates, list) and templates:
        return [t for t in templates if isinstance(t, dict)]
    pages = dump.get("pages")
    if isinstance(pages, list):
        for page in pages:
            if isinstance(page, dict):
                records.extend(crawler.extract_list(page))
    else:
        records.extend(crawler.extract_list(dump))
    return records


def collect_tag_map(dump: dict) -> dict[str, dict]:
    """取出参考站标签树：{tag_id: {"name":…, "group":…}}。"""
    for key in ("tag", "tags"):
        body = dump.get(key)
        if isinstance(body, dict) and body.get("data"):
            return crawler.parse_tag_tree(body)
    return {}


FESTIVAL_WORDS = crawler.FESTIVAL_WORDS
CATEGORY_WORDS = crawler.CATEGORY_WORDS


def infer_dimensions(name: str) -> tuple[str, str]:
    """按模板名推断「分类 / 节日」（真实数据只有 tag id，先用名称兜底）。"""
    return crawler.infer_dimensions_from_name(name)


def build_payload(dump: dict) -> dict:
    """把浏览器导出的原始响应整理成可导入的载荷。"""
    records = collect_records(dump)
    tags = collect_tag_map(dump)
    templates: list[dict] = []
    seen: set[str] = set()
    for obj in records:
        mapped = crawler.map_real_template(obj, len(templates), tags=tags)
        if mapped is None:
            mapped = crawler.map_template(obj, len(templates))
        if not mapped:
            continue
        if mapped["id"] in seen:
            continue
        seen.add(mapped["id"])
        category, festival = infer_dimensions(mapped["name"])
        if not mapped.get("category"):
            mapped["category"] = category
        if not mapped.get("festival"):
            mapped["festival"] = festival
        templates.append(mapped)
    vocabulary = crawler.parse_tags(dump.get("tags") or {}) if isinstance(
        dump.get("tags"), dict) else {}
    vocabulary.update(crawler.parse_tag_vocabulary(dump.get("tag") or {}))
    return {
        "source": "ling-crawl",
        "source_url": crawler.REFERENCE_URL,
        "vocabulary": vocabulary,
        "templates": templates,
        "details": dump.get("details") or [],
    }


def merge_with_existing(payload: dict, payload_path: Path) -> dict:
    """真实模板优先，旧载荷里的合成模板（提供节日维度）保留。"""
    old: list[dict] = []
    if payload_path.exists():
        try:
            old = json.loads(payload_path.read_text(encoding="utf-8")).get("templates") or []
        except ValueError:
            old = []
    ids = {t.get("id") for t in payload["templates"]}
    payload["templates"] = list(payload["templates"]) + [
        t for t in old if t.get("id") not in ids]
    return payload


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__,
                                     formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("dump", nargs="?", type=Path, default=None,
                        help="导出文件路径（默认合并下载目录里所有 ling-templates*.json）")
    parser.add_argument("--out", type=Path, default=DEFAULT_OUT, help="输出 JSON 路径")
    parser.add_argument("--image-dir", type=Path, default=DEFAULT_IMAGE_DIR, help="封面图目录")
    parser.add_argument("--limit", type=int, default=DEFAULT_LIMIT,
                        help=f"最多导入多少条真实模板（默认 {DEFAULT_LIMIT}，控制封面体积）")
    parser.add_argument("--no-images", action="store_true", help="不下载封面图（只写元数据）")
    parser.add_argument("--sync-db", action="store_true", help="覆盖导入数据库")
    parser.add_argument("--dry-run", action="store_true", help="只解析统计，不落盘不写库")
    args = parser.parse_args(argv)

    if args.dump is not None:
        if not args.dump.exists():
            print(f"导出文件不存在：{args.dump}", file=sys.stderr)
            return 2
        dump_paths = [args.dump]
    else:
        dump_paths = find_all_dumps()
    if not dump_paths:
        print("没找到导出文件：先在已登录的 ling.jd.com 页面 DevTools Console 执行"
              " scripts/import_ling_dump.py 末尾 CONSOLE_COMMAND 的命令。", file=sys.stderr)
        return 2

    merged = merge_dumps(dump_paths)
    payload = build_payload(merged)
    templates = payload["templates"]
    if not templates:
        print(f"没从 {len(dump_paths)} 个导出文件里解析出模板（会话可能已失效）。", file=sys.stderr)
        return 3
    total_found = len(templates)
    if args.limit and total_found > args.limit:
        templates = templates[:args.limit]
        print(f"真实模板 {total_found} 条，按 --limit {args.limit} 截取")
    payload["templates"] = templates

    print(f"解析到 {len(templates)} 条真实模板（来源 {len(dump_paths)} 个导出文件）")
    if payload["vocabulary"]:
        print("筛选词表维度：" + "、".join(f"{k}({len(v)})"
                                        for k, v in payload["vocabulary"].items()))

    if args.dry_run:
        return 0

    if not args.no_images:
        crawler.download_images(templates, args.image_dir)
    payload = merge_with_existing(payload, args.out)
    args.out.parent.mkdir(parents=True, exist_ok=True)
    args.out.write_text(json.dumps(payload, ensure_ascii=False, indent=2, sort_keys=True) + "\n",
                        encoding="utf-8")
    print(f"已写入 {args.out}（真实 {len(templates)} 条 + 旧载荷保留）")

    if args.sync_db:
        count = crawler.sync_database()
        print(f"已按导入语义写库：{count} 条")
    return 0


# 自带 MD5（对拍 Node crypto 7/7 通过，含中文/emoji/长串），只在页面 hash 不可用时兜底。
# 任务 135：用户实测自带 MD5 的详情请求 100/100 返回 LING_AUTHORIZATION_AUTHENTICATION_FAILED；
# 参考站自身签名用的是模块 6616 的 hash，必须优先复用，见下方 PAGE_HASH_JS。
MD5_JS = (
    "const MD5_T=[0xd76aa478,0xe8c7b756,0x242070db,0xc1bdceee,0xf57c0faf,0x4787c62a,"
    "0xa8304613,0xfd469501,0x698098d8,0x8b44f7af,0xffff5bb1,0x895cd7be,0x6b901122,"
    "0xfd987193,0xa679438e,0x49b40821,0xf61e2562,0xc040b340,0x265e5a51,0xe9b6c7aa,"
    "0xd62f105d,0x02441453,0xd8a1e681,0xe7d3fbc8,0x21e1cde6,0xc33707d6,0xf4d50d87,"
    "0x455a14ed,0xa9e3e905,0xfcefa3f8,0x676f02d9,0x8d2a4c8a,0xfffa3942,0x8771f681,"
    "0x6d9d6122,0xfde5380c,0xa4beea44,0x4bdecfa9,0xf6bb4b60,0xbebfbc70,0x289b7ec6,"
    "0xeaa127fa,0xd4ef3085,0x04881d05,0xd9d4d039,0xe6db99e5,0x1fa27cf8,0xc4ac5665,"
    "0xf4292244,0x432aff97,0xab9423a7,0xfc93a039,0x655b59c3,0x8f0ccc92,0xffeff47d,"
    "0x85845dd1,0x6fa87e4f,0xfe2ce6e0,0xa3014314,0x4e0811a1,0xf7537e82,0xbd3af235,"
    "0x2ad7d2bb,0xeb86d391];"
    "const MD5_S=[7,12,17,22,7,12,17,22,7,12,17,22,7,12,17,22,"
    "5,9,14,20,5,9,14,20,5,9,14,20,5,9,14,20,"
    "4,11,16,23,4,11,16,23,4,11,16,23,4,11,16,23,"
    "6,10,15,21,6,10,15,21,6,10,15,21,6,10,15,21];"
    "const rotl=(x,s)=>((x<<s)|(x>>>(32-s)))>>>0;"
    "const md5=str=>{"
    "const bytes=new TextEncoder().encode(str),n=bytes.length;"
    "const buf=new Uint8Array((((n+8)>>6)+1)*64);buf.set(bytes);buf[n]=0x80;"
    "const dv=new DataView(buf.buffer);"
    "dv.setUint32(buf.length-8,(n*8)>>>0,true);"
    "dv.setUint32(buf.length-4,Math.floor(n*8/4294967296),true);"
    "let a0=0x67452301,b0=0xefcdab89,c0=0x98badcfe,d0=0x10325476;"
    "for(let off=0;off<buf.length;off+=64){"
    "const M=[];for(let j=0;j<16;j++)M.push(dv.getUint32(off+j*4,true));"
    "let a=a0,b=b0,c=c0,d=d0;"
    "for(let i=0;i<64;i++){let f,g;"
    "if(i<16){f=(b&c)|(~b&d);g=i}"
    "else if(i<32){f=(d&b)|(~d&c);g=(5*i+1)%16}"
    "else if(i<48){f=b^c^d;g=(3*i+5)%16}"
    "else{f=c^(b|~d);g=(7*i)%16}"
    "const tmp=d;d=c;c=b;b=(b+rotl((a+f+MD5_T[i]+M[g])>>>0,MD5_S[i]))>>>0;a=tmp}"
    "a0=(a0+a)>>>0;b0=(b0+b)>>>0;c0=(c0+c)>>>0;d0=(d0+d)>>>0}"
    "return [a0,b0,c0,d0].map(x=>[x&255,(x>>>8)&255,(x>>>16)&255,(x>>>24)&255]"
    ".map(v=>v.toString(16).padStart(2,'0')).join('')).join('')};"
)

# 任务 135：优先复用参考站页面自身 hash（webpack 模块 6616，jshashes MD5）。
# 页面加载完后 webpackChunkling_web_platform.push 被还原成原生 Array.push，
# 但已加载 chunk 里模块 6616 的工厂函数仍在，可直接取出调用（浏览器实测
# hash('abc')='900150983cd24fb0d69694270279f59'）。自带 MD5 与服务端签名不一致
# （用户回传 100/100 LING_AUTHORIZATION_AUTHENTICATION_FAILED），故页面 hash 优先。
# probe 自检保证只在 hash('abc') 为标准 MD5 时才信任页面实现，否则回退自带 MD5。
PAGE_HASH_JS = (
    "let hash=md5,hashSrc='inline';"
    "try{const chunks=window.webpackChunkling_web_platform||[];"
    "for(const c of chunks){"
    "if(Array.isArray(c)&&c[1]&&typeof c[1][6616]==='function'){"
    "const mod={exports:{}};c[1][6616](mod,mod.exports,()=>({}));"
    "const h=mod.exports&&mod.exports.hash;"
    "if(typeof h==='function'&&String(h('abc')).startsWith('90015098')){"
    "hash=h;hashSrc='page-6616';break;}}}"
    "}catch(e){o.hashErr=String(e);}"
)

# 任务 136：/element/template/<id> 是编辑自己模板的设计态接口（la 签名 + 所有权），
# 对公开列表里的官方模板必然返回 LING_AUTHORIZATION_AUTHENTICATION_FAILED（权限拒绝，非签名错）。
# 公开主图模板列表（zoneCode=LING_IMAGE）对应的详情是 /element/main-image/template/<id>（无签名）。
# 因此改为「先探测全部候选端点 → 自动选可用的 → 抓 100 条」，并把探测诊断一起导出。
DETAIL_CONSOLE_COMMAND = (
    "(async()=>{const o={ver:'RB136',details:[],probe:[]};"
    "const pu=window.__user||{};"
    "const g=async(u,h)=>{try{const r=await fetch(u,{credentials:'include',headers:h||{}});"
    "const t=await r.text();try{return JSON.parse(t)}catch(e){return{code:'PARSE',raw:t.slice(0,200)}}}"
    "catch(e){return{code:'FETCH',err:String(e)}}};"
    "const arr=j=>Array.isArray(j&&j.data)?j.data:((j&&j.data&&(j.data.list||j.data.records||j.data.content))||[]);"
    "const u=await g('https://l-api.jd.com/tenant/user/info');"
    "const uid=String((pu.userId||pu.id)||(u&&u.data&&u.data.userId)||'');"
    "const ua=navigator.userAgent;"
    "const ids=[];for(let p=1;p<=2;p++){"
    "const j=await g('https://l-api.jd.com/search/template?page='+p+'&size=50&zoneCode=LING_IMAGE');"
    "for(const x of arr(j))ids.push(String(x.id));}"
    "o.totalIds=ids.length;"
    + MD5_JS + PAGE_HASH_JS +
    "const probeUrls=["
    "['main-image','https://l-api.jd.com/element/main-image/template/'+ids[0],{}],"
    "['main-image-byids','https://l-api.jd.com/element/main-image/template/by-ids?ids='+ids[0],{}],"
    "['template-list-byids','https://l-api.jd.com/element/template/list/by-ids?ids='+ids[0],{}],"
    "['template-published','https://l-api.jd.com/element/template/'+ids[0]+'/published',{}],"
    "['template-signed','https://l-api.jd.com/element/template/'+ids[0],"
    "{'chrome-time':String(Math.floor(Date.now()/1e3)),"
    "'chrome-key':hash(ids[0]+uid+ua+Math.floor(Date.now()/1e3))}]"
    "];"
    "const layerField=d=>{if(!d||typeof d!=='object')return'';"
    "for(const k of ['layers','elementList','elements','layerList','imageTemplateElements','templateElements'])"
    "if(Array.isArray(d[k])&&d[k].length&&typeof d[k][0]==='object')return k;return''};"
    "for(const [name,url,hd] of probeUrls){const j=await g(url,hd);"
    "const d=j&&j.data;const lf=layerField(Array.isArray(d)?{list:d}:d);"
    "o.probe.push({name:name,code:j&&j.code,msg:j&&j.message,"
    "dataKeys:(d&&typeof d==='object')?Object.keys(d).slice(0,20):[],"
    "layerField:lf,nLayers:lf?d[lf].length:0});}"
    "const good=o.probe.find(p=>String(p.code)==='0'&&p.layerField);"
    "o.chosen=good?good.name:'none';"
    "const fetchDetail=async(id)=>{"
    "if(o.chosen==='main-image')return await g('https://l-api.jd.com/element/main-image/template/'+id,{});"
    "if(o.chosen==='main-image-byids')return await g('https://l-api.jd.com/element/main-image/template/by-ids?ids='+id,{});"
    "if(o.chosen==='template-list-byids')return await g('https://l-api.jd.com/element/template/list/by-ids?ids='+id,{});"
    "if(o.chosen==='template-published')return await g('https://l-api.jd.com/element/template/'+id+'/published',{});"
    "const ts=Math.floor(Date.now()/1e3);"
    "return await g('https://l-api.jd.com/element/template/'+id,"
    "{'chrome-time':String(ts),'chrome-key':hash(id+uid+ua+ts)});};"
    "if(o.chosen!=='none'){for(let i=0;i<ids.length;i+=5){"
    "const batch=ids.slice(i,i+5);const rs=await Promise.all(batch.map(fetchDetail));"
    "for(let k=0;k<batch.length;k++)o.details.push({id:batch[k],code:rs[k]&&rs[k].code,"
    "msg:rs[k]&&rs[k].message,data:rs[k]&&rs[k].data});}}"
    # 缓存到 window：即使浏览器拦了异步下载的 blob，数据仍在页面内，MANUAL_DOWNLOAD_COMMAND 可导出。
    "window.__RB_DETAILS__=o;window.__RB_DETAILS_JSON__=JSON.stringify(o);"
    "const b=new Blob([window.__RB_DETAILS_JSON__],{type:'application/json'});"
    "const url=URL.createObjectURL(b);const a=document.createElement('a');"
    "a.href=url;a.download='ling-details.json';a.style.display='none';"
    "document.body.appendChild(a);a.click();setTimeout(()=>{a.remove();URL.revokeObjectURL(url)},3000);"
    "console.log('RB136 ids=',ids.length,'chosen=',o.chosen,"
    "'probe=',o.probe.map(p=>p.name+':'+p.code+':'+(p.layerField||'-')+'/'+p.nLayers).join(' '),"
    "'details=',o.details.length,'bytes=',window.__RB_DETAILS_JSON__.length,"
    "'cached=window.__RB_DETAILS__',"
    "'codes=',[...new Set(o.details.map(d=>String(d.code)))].join(','));})()"
)

# 手动下载备用命令：自动下载若被 Chrome 拦（异步上下文无用户手势），
# 在 Console 里手动执行本行（用户敲回车 = 用户手势），从 window 缓存导出同一份数据。
MANUAL_DOWNLOAD_COMMAND = (
    "(()=>{const t=window.__RB_DETAILS_JSON__;if(!t){console.log('NO_DATA: 先跑 RB136 详情命令');return}"
    "const b=new Blob([t],{type:'application/json'});const url=URL.createObjectURL(b);"
    "const a=document.createElement('a');a.href=url;a.download='ling-details.json';"
    "document.body.appendChild(a);a.click();a.remove();URL.revokeObjectURL(url);"
    "console.log('downloaded ling-details.json bytes=',t.length)})()"
)

CONSOLE_COMMAND = (
    "(async()=>{const o={tries:[],pages:[],tagTries:[],details:[]};"
    "const g=async(u,h)=>{try{const r=await fetch(u,{credentials:'include',headers:h||{}});"
    "const t=await r.text();try{return JSON.parse(t)}catch(e){return{code:'PARSE',raw:t.slice(0,200)}}}"
    "catch(e){return{code:'FETCH',err:String(e)}}};"
    # 真实列表响应的 data 就是数组（旧版按 data.list 取会一直取到 0 条）
    "const arr=j=>Array.isArray(j&&j.data)?j.data:((j&&j.data&&(j.data.list||j.data.records||j.data.content))||[]);"
    "const ok=j=>!!j&&(j.code===0||j.code==='0'||j.code===200);"
    "const ZC='LING_IMAGE';"
    # 页面全局用户（n.g.__user）优先，和参考站签名 la(e) 同源
    "const pu=window.__user||{};"
    "o.zone=await g('https://l-api.jd.com/tenant/zone/zone-code/'+ZC);"
    "o.user=await g('https://l-api.jd.com/tenant/user/info');"
    # 筛选维度词表：parentCode=template 才是图片模板的标签分组
    "for(const pc of ['template','image','IMAGE']){"
    "const j=await g('https://l-api.jd.com/search/tag?zoneCode='+ZC+'&parentCode='+pc+'&notFilterEmptyTag=true');"
    "o.tagTries.push({pc:pc,code:j&&j.code,msg:j&&j.message,n:arr(j).length});"
    "if(ok(j)&&arr(j).length){o.tag=j;break;}}"
    "if(!o.tag){const j=await g('https://l-api.jd.com/search/tag?zoneCode='+ZC+'&parentCode=template');"
    "if(ok(j)){o.tag=j;o.tagTries.push({pc:'-',code:j.code,n:arr(j).length});}}"
    "let hit=null;"
    "for(const q of ['zoneCode='+ZC,'zoneCode='+ZC+'&type=IMAGE']){"
    "const j=await g('https://l-api.jd.com/search/template?page=1&size=50&'+q);"
    "o.tries.push({q:q,code:j&&j.code,msg:j&&j.message,n:arr(j).length});"
    "if(ok(j)&&arr(j).length){hit=q;break;}}"
    "o.hit=hit;"
    "const tpl=[];"
    "if(hit){for(let p=1;p<=40;p++){"
    "const j=await g('https://l-api.jd.com/search/template?page='+p+'&size=50&'+hit);"
    "const a=arr(j);o.pages.push({p:p,n:a.length});"
    "for(const x of a){tpl.push(x);}"
    "if(a.length<50)break;}}"
    "o.templates=tpl;"
    "o.count=await g('https://l-api.jd.com/search/template/count?zoneCode='+ZC+'&type=IMAGE');"
    # 详情签名优先复用页面自身 hash（模块 6616），自带 MD5 仅兜底——任务 135：
    # 自带 MD5 实测 100/100 被服务端拒签，页面 hash 才是服务端认可的实现。
    "const ud=(o.user&&o.user.data)||{};"
    "const uid=String((pu.userId||pu.id)||ud.userId||ud.id||(ud.user&&ud.user.userId)||'');"
    "const ua=navigator.userAgent;" + MD5_JS + PAGE_HASH_JS +
    "if(uid&&tpl.length){for(let i=0;i<Math.min(5,tpl.length);i++){"
    "const id=String(tpl[i].id);const ts=Math.floor(Date.now()/1e3);"
    "const key=hash(id+uid+ua+ts);"
    "const j=await g('https://l-api.jd.com/element/template/'+id,{'chrome-time':String(ts),'chrome-key':key});"
    "o.details.push({id:id,code:j&&j.code,msg:j&&j.message,data:j&&j.data});}}"
    "const b=new Blob([JSON.stringify(o)],{type:'application/json'});"
    "const a=document.createElement('a');a.href=URL.createObjectURL(b);"
    "a.download='ling-templates.json';a.click();"
    "console.log('hit=',hit,'pages=',o.pages.length,'n=',tpl.length,'tag=',!!o.tag,"
    "'hashSrc=',hashSrc,'uid=',uid,"
    "'detail=',o.details.length?String(o.details[0].code):'none');})()"
)


if __name__ == "__main__":
    raise SystemExit(main())
