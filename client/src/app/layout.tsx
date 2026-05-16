import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import "bootstrap/dist/css/bootstrap.min.css";
import "bootstrap-icons/font/bootstrap-icons.css";
import "react-toastify/dist/ReactToastify.css";
import { ToastContainer } from "react-toastify";
import { SocketProvider } from "@/context/SocketContext";
import ConditionalNavbar from "@/components/ConditionalNavbar";

import { Inter } from "next/font/google";
import { AuthProvider } from "@/context/AuthContext";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});
const inter = Inter({ subsets: ["latin", "vietnamese"] });
const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});


export const metadata: Metadata = {
  title: "social networking",
  description: "ứng dụng xã hội mini",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>)

 {
  return (
    <html lang="en" className={`${geistSans.variable} ${geistMono.variable}`}>
<body className={`${inter.className} bg-gray-100 min-h-screen`}>
  <AuthProvider>
        <SocketProvider>
          <ConditionalNavbar />
          <main className="">
            {children}
          </main>          
          <ToastContainer />        
          </SocketProvider>
          </AuthProvider>
      </body>
    </html>
  );
}
