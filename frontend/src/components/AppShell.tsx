import type { ReactNode } from "react";
import AppSideNav from "./AppSideNav";
import "./AppShell.css";

/**
 * 全站统一外壳：品牌 + 顶栏 + 侧栏 + 主内容。
 *
 * 任何带导航的页面都必须用它，禁止页面各自写 brand / topbar / sidebar 样式——
 * 否则同一份 AppSideNav 会出现多套皮肤（历史问题：我的空间与收藏夹侧栏宽/底色/字号全不同）。
 * className / testId 参数只为兼容既有测试选择器，视觉一律由 AppShell.css 决定。
 */
export default function AppShell({
  children,
  actions,
  footer,
  footerClassName,
  brandTestId = "brand-mark",
  rootTestId = "app-shell",
  rootClassName,
  topbarClassName,
  sidebarClassName,
  sidebarTestId,
  sidebarLabel = "主导航",
  mainClassName,
  mainTestId,
}: {
  children: ReactNode;
  actions?: ReactNode;
  footer?: ReactNode;
  footerClassName?: string;
  brandTestId?: string;
  rootTestId?: string;
  rootClassName?: string;
  topbarClassName?: string;
  sidebarClassName?: string;
  sidebarTestId?: string;
  sidebarLabel?: string;
  mainClassName?: string;
  mainTestId?: string;
}) {
  const cls = (base: string, extra?: string) => [base, extra].filter(Boolean).join(" ");
  return (
    <div className={cls("app-shell", rootClassName)} data-testid={rootTestId}>
      <header className={cls("app-topbar", topbarClassName)}>
        <div className="app-brand">
          <img className="brand-mark" src="/icons/brand.svg" alt="" data-testid={brandTestId} />
          <strong>RetouchBench</strong>
        </div>
        <div className="app-topbar-actions">{actions}</div>
      </header>
      <div className="app-body">
        <aside
          className={cls("app-sidebar", sidebarClassName)}
          data-testid={sidebarTestId}
          aria-label={sidebarLabel}
        >
          <AppSideNav icons />
        </aside>
        <main className={cls("app-main", mainClassName)} data-testid={mainTestId}>
          {children}
        </main>
      </div>
      {footer ? <footer className={cls("app-footer", footerClassName)}>{footer}</footer> : null}
    </div>
  );
}
