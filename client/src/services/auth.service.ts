import api from "@/lib/api";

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
}

export default new AuthService;