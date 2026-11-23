import Header from "@/components/layout/Header";
import Footer from "@/components/layout/Footer";
import CustomerChat from "@/components/chat/CustomerChat";

export default function PublicLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <Header />
      <main id="noi-dung">{children}</main>
      <Footer />
      <CustomerChat />
    </>
  );
}
