"use client";

import React, { createContext, useContext, useState, useEffect } from "react";
import { User } from "@/types/database";

interface AuthContextType {
  currentUser: User | null;
  setCurrentUser: (user: User | null) => void;
}

const AuthContext = createContext<AuthContextType>({
  currentUser: null,
  setCurrentUser: () => {},
});

export const AuthProvider = ({ children }: { children: React.ReactNode }) => {
 
  const [currentUser, setCurrentUser] = useState<User | null>(() => {
    if (typeof window !== "undefined") {
      const userJson = localStorage.getItem("user");
      if (userJson) {
        try {
          return JSON.parse(userJson);
        } catch (error) {
          console.error("Lỗi parse user json:", error);
          return null;
        }
      }
    }
    return null;
  });

  // Có thể giữ lại useEffect này để đồng bộ hóa nếu localStorage bị thay đổi từ tab khác (Tùy chọn)
  useEffect(() => {
    const handleStorageChange = (e: StorageEvent) => {
      if (e.key === "user") {
        setCurrentUser(e.newValue ? JSON.parse(e.newValue) : null);
      }
    };
    
    window.addEventListener("storage", handleStorageChange);
    return () => window.removeEventListener("storage", handleStorageChange);
  }, []);

  return (
    <AuthContext.Provider value={{ currentUser, setCurrentUser }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => useContext(AuthContext);