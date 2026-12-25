export default function HomePage() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-background px-6 text-center">
      <span className="mb-3 inline-flex items-center rounded-full bg-primary/10 px-3 py-1 text-xs font-semibold text-primary-hover">
        Shop Giải Khát v2
      </span>
      <h1 className="text-3xl font-bold tracking-tight text-foreground sm:text-4xl">
        Đồ uống tươi mát, giao hàng nhanh chóng
      </h1>
      <p className="mt-3 max-w-md text-sm text-muted-foreground sm:text-base">
        Nền tảng cửa hàng trực tuyến và bán hàng tại quầy (POS) đang được hoàn
        thiện.
      </p>
    </main>
  );
}
