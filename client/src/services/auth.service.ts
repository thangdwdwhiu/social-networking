import api from "@/lib/api";

class AuthService {


    async login(payload: unknown) {
        return api("/users/login", {
            method: "POST",
            body: JSON.stringify(payload)
        });
    }
}

export default new AuthService;