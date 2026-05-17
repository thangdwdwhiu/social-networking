import api from "@/lib/api";

export interface Session {
  id: number;
  deviceInfo: string;
  ipAddress: string;
  lastActiveAt: string;
  isCurrentDevice: boolean;
}

class AuthService {
    async login(payload: unknown) {
        return api("/users/login", {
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
}

export default new AuthService;