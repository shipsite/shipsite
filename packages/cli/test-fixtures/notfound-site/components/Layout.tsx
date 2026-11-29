export default function Layout({ children, locale }: { children: React.ReactNode; locale: string }) {
  return <div data-layout={locale}>{children}</div>;
}
