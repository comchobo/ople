import { SiteFooter } from "@/components/navigation/site-footer";
import { SiteHeader } from "@/components/navigation/site-header";

export default function WorkspaceLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="grid h-dvh place-items-center bg-[#eaeaea] text-[15px] leading-[1.6] text-[#222] break-keep [font-family:'Pretendard_Variable',Pretendard,system-ui,sans-serif] selection:bg-[#222] selection:text-white">
      <div
        id="app"
        className="m-auto flex h-dvh w-[min(100%,1194px)] flex-col overflow-hidden border border-[#d4d4d4] bg-white"
      >
        <SiteHeader />
        {children}
        <SiteFooter />
      </div>
    </div>
  );
}
