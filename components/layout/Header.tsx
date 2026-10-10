"use client"
import Link from "next/link";
import Image from "next/image";
import { navLinks } from "@/data/nav";
import { useState } from "react";


export default function Header() {
    const [isMobileOpen, setIsMobileOpen] = useState(false);


    return (
        <header className="w-full bg-cream sticky top-0 z-50">
            <div className="max-w-[var(--breakpoint-2xl)] mx-auto px-6 h-20 md:h-24 flex items-center justify-between relative">
                {/* Logo */}
                <Link href="/" className="flex-shrink-0 relative h-12 md:h-16 w-40 md:w-60">
                    <Image
                        src="/logo.svg"
                        alt="Liu Shan Men Logo"
                        fill
                        sizes="(max-width: 768px) 160px, 240px"
                        className="header-logo object-contain object-left mix-blend-multiply"
                        priority
                    />
                </Link>

                {/* Navigation */}
                <nav className="hidden md:flex items-center gap-8 lg:gap-12 absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2">
                    {navLinks.map((link) => (
                        <Link
                            key={link.href}
                            href={link.href}
                            className="text-ink font-semibold hover:text-brand transition-colors text-[15px]"
                        >
                            {link.label}
                        </Link>
                    ))}
                </nav>

                {/* Action Button */}
                <div className="hidden md:block flex-shrink-0">
                    <Link href="/booking" className="booking-btn ">
                        Đặt bàn
                    </Link>
                </div>

                {/* Mobile Menu Toggle (Placeholder) */}
                <button className="md:hidden text-ink p-2" aria-label="Toggle Menu">
                    <svg
                        xmlns="http://www.w3.org/2000/svg"
                        width="24"
                        height="24"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                    >
                        <line x1="4" x2="20" y1="12" y2="12" />
                        <line x1="4" x2="20" y1="6" y2="6" />
                        <line x1="4" x2="20" y1="18" y2="18" />
                    </svg>
                </button>
            </div>
        </header>
    )
}