import api from "@/lib/api";
import { User } from "@/types/database";

export interface Session {
  id: number;
  deviceInfo: string;
  ipAddress: string;
  lastActiveAt: string;
  isCurrentDevice: boolean;
}

export interface LoginResponse {
    user: User;
}

class AuthService {
    async login(payload: unknown): Promise<LoginResponse> {
        return api<LoginResponse>("/users/login", {
            method: "POST",
            body: JSON.stringify(payload)
        });
    }

    async logout() {
        return api("/users/logout", {method: "POST", credentials: "include"})
    }

    async getSessions(): Promise<Session[]> {
        return api<Session[]>("/auth/sessions", { credentials: "include" });
    }

    async revokeSession(sessionId: number): Promise<{ success: boolean; message: string }> {
        return api<{ success: boolean; message: string }>(`/auth/sessions/${sessionId}`, {
            method: "DELETE",
            credentials: "include"
        });
    }

    async logoutAllSessions(): Promise<{ success: boolean; message: string }> {
        return api<{ success: boolean; message: string }>("/auth/sessions/logout-all", {
            method: "POST",
            credentials: "include"
        });
    }

    async forgotPassword(email: string): Promise<{ success: boolean; message: string }> {
        return api<{ success: boolean; message: string }>("/auth/forgot-password", {
            method: "POST",
            body: JSON.stringify({ email }),
        });
    }

    async resetPassword(token: string, newPassword: string): Promise<{ success: boolean; message: string }> {
        return api<{ success: boolean; message: string }>("/auth/reset-password", {
            method: "POST",
            body: JSON.stringify({ token, newPassword }),
        });
    }
}

export default new AuthService;
