"use client"
export default function Footer() {
    return (
        <footer className="w-full bg-cream py-6 md:py-8 border-t border-sand">
            <div className="max-w-[var(--breakpoint-2xl)] mx-auto px-6 flex flex-col md:flex-row items-center justify-between text-[14px] md:text-[15px] font-medium text-muted gap-4 text-center md:text-left">
                <p>
                    &copy; 2026 Liu Shan Men Taiwan Hotpot
                </p>
                <div className="branch">
                    <p className="tracking-wide">
                    [Chi nhánh Q7 : 1040 NVL] &middot; [09xxxxxxx] 
                    </p>
                    <p className="tracking-wide">
                    [Chi nhánh BT : 1040 NVL] &middot; [09xxxxxxx] 
                    </p>
                    <p className="tracking-wide">
                    [Chi nhánh TB : 1040 NVL] &middot; [09xxxxxxx] 
                    </p>
                </div>
            </div>
        </footer>
    );
}