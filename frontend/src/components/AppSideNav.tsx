import { Link, useLocation } from "react-router-dom";

export type SideNavItem = {
  label: string;
  to: string;
  icon?: string;
};

/**
 * 全站统一侧边栏入口。
 *
 * 任何页面都用同一份清单渲染，避免「点收藏夹/回收站后其余入口消失」。
 */
export const SIDE_NAV_ITEMS: SideNavItem[] = [
  { label: "热门推荐", to: "/", icon: "/icons/nav/hot.svg" },
  { label: "模板中心", to: "/templates", icon: "/icons/nav/templates.svg" },
  { label: "我的空间", to: "/space", icon: "/icons/nav/space.svg" },
  { label: "素材库", to: "/library/assets", icon: "/icons/nav/assets.svg" },
  { label: "收藏夹", to: "/library/favorites", icon: "/icons/nav/favorite.svg" },
  { label: "回收站", to: "/library/recycle", icon: "/icons/nav/recycle.svg" },
];

const MINE_LABELS = ["我的空间", "收藏夹", "回收站"];

export default function AppSideNav({ className, icons = false }: {
  className?: string;
  icons?: boolean;
}) {
  const location = useLocation();
  const path = location.pathname;
  const renderLink = (item: SideNavItem) => {
    const target = item.to.split("?")[0];
    const active = path === target;
    return (
      <Link key={item.to} to={item.to} className={active ? "active" : ""}
            aria-current={active ? "page" : undefined}>
        {icons && item.icon ? (
          <span className="nav-icon" style={{ maskImage: `url(${item.icon})` }} aria-hidden="true" />
        ) : null}
        <span>{item.label}</span>
      </Link>
    );
  };
  const mainItems = SIDE_NAV_ITEMS.filter((i) => !MINE_LABELS.includes(i.label));
  const mineItems = SIDE_NAV_ITEMS.filter((i) => MINE_LABELS.includes(i.label));
  return (
    <nav className={className} data-testid="side-nav">
      {mainItems.map(renderLink)}
      <div className="nav-group-mine" data-testid="side-nav-group-mine">
        <div className="nav-group-title">我的内容</div>
        {mineItems.map(renderLink)}
      </div>
    </nav>
  );
}
