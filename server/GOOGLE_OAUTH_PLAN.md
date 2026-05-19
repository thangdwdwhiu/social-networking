# Kế hoạch triển khai Đăng nhập / Đăng ký bằng Google

## 1. Kiến trúc tổng thể (Google Authorization Code Flow + PKCE)

```
[FE (React)]                    [BE (Quarkus)]                     [Google]
     |                               |                                |
     |-- 1. Redirect user to Google -|                                |
     |   consent screen              |                                |
     |<---- Google callback ---------|                                |
     |   (authorization code)        |                                |
     |                               |                                |
     |-- 2. POST /api/v1/auth/google |                                |
     |   { code: "auth_code" } ----->|                                |
     |                               |-- 3. Exchange code for tokens->|
     |                               |<-- id_token + access_token ----|
     |                               |                                |
     |                               |-- 4. Verify id_token (JWT)     |
     |                               |-- 5. Find or Create User       |
     |                               |-- 6. Create Session (như login |
     |                               |      thường)                   |
     |<-- 7. Set cookie "token"      |                                |
     |   { user: {...} }             |                                |
```

## 2. Luồng chi tiết

### Bước 1: FE lấy Authorization Code từ Google

FE dùng **Google Identity Services** (`@react-oauth/google` hoặc thư viện tương tự):

```
1. User click "Đăng nhập bằng Google"
2. FE gọi Google OAuth consent screen với client_id
3. User chọn tài khoản, đồng ý
4. Google redirect về FE callback URL kèm ?code=AUTHORIZATION_CODE
```

### Bước 2: FE gửi code cho BE

```
POST /api/v1/auth/google
Content-Type: application/json
```

**Request body:**
```json
{
  "code": "4/0AeaYSHB...",
  "redirectUri": "http://localhost:3000/auth/google/callback"
}
```

### Bước 3: BE xử lý

1. **Exchange code lấy tokens từ Google:**
   - Gọi `POST https://oauth2.googleapis.com/token` với:
     - `code`, `client_id`, `client_secret`, `redirect_uri`, `grant_type=authorization_code`
   - Nhận về `id_token` (JWT) + `access_token`

2. **Verify id_token:**
   - Dùng Google's public keys (`https://www.googleapis.com/oauth2/v3/certs`) verify chữ ký JWT
   - Check `iss`, `aud`, `exp`

3. **Trích xuất thông tin user từ payload id_token:**
   ```json
   {
     "sub": "1234567890",
     "email": "user@gmail.com",
     "name": "Nguyễn Văn A",
     "picture": "https://lh3.googleusercontent.com/a/...",
     "email_verified": true
   }
   ```

4. **Find or Create User:**
   - `googleId` = `sub` (cần thêm cột mới)
   - `email` = `email` từ Google
   
   | Tình huống | Hành động |
   |---|---|
   | Tìm thấy user theo `googleId` | Login — tạo session mới |
   | Email tồn tại nhưng chưa có `googleId` | Link tài khoản → gán `googleId` |
   | Email chưa tồn tại | Register — tạo user mới với `googleId`, `fullName`, `avatarUrl`, password = null |

5. **Tạo Session:**
   - Tạo token UUID (giống hệt `login()` hiện tại)
   - Lưu session vào DB
   - Set cookie `token`

6. **Response trả về:**

```json
{
  "token": "uuid-session-token",
  "user": {
    "id": 1,
    "fullName": "Nguyễn Văn A",
    "email": "user@gmail.com",
    "avatarUrl": "https://lh3.googleusercontent.com/a/...",
    "bio": null,
    "createdAt": "2026-05-19T10:00:00"
  },
  "isNewUser": false
}
```

Cookie `token` được set (giống hệt endpoint login hiện tại).

## 3. Thay đổi BE cần thực hiện

### 3.1. Thêm dependency vào `pom.xml`

```xml
<!-- Google API Client để verify id_token -->
<dependency>
    <groupId>com.google.api-client</groupId>
    <artifactId>google-api-client</artifactId>
    <version>2.7.0</version>
</dependency>
```

### 3.2. Thêm cột `google_id` vào bảng `users`

**Entity `User.java`** — thêm field:
```java
@Column(name = "google_id", unique = true)
private String googleId;
```

DB migration: Hibernate `generation: update` tự thêm cột.

### 3.3. Cấu hình mới trong `application-dev.yml` / `application-prod.yml`

```yaml
app:
  google:
    client-id: ${GOOGLE_CLIENT_ID:xxx.apps.googleusercontent.com}
    client-secret: ${GOOGLE_CLIENT_SECRET:xxx}
```

### 3.4. DTO mới

**`GoogleLoginRequest.java`** (`dto/request/`):
```java
@Getter @Setter
public class GoogleLoginRequest {
    @NotBlank
    private String code;
    @NotBlank
    private String redirectUri;
}
```

**`GoogleLoginResponse.java`** — có thể dùng lại `AuthResponse` + thêm `isNewUser`.

### 3.5. Service mới: `GoogleAuthService.java`

```java
@ApplicationScoped
public class GoogleAuthService {

    @Inject UserRepository userRepository;
    @Inject SessionRepository sessionRepository;

    @ConfigProperty(name = "app.google.client-id")  String clientId;
    @ConfigProperty(name = "app.google.client-secret") String clientSecret;

    public AuthResponse authenticate(String code, String redirectUri) {
        // 1. Exchange code -> tokens
        // 2. Verify id_token
        // 3. Extract payload
        // 4. Find or create User
        // 5. Create Session
        // 6. Return AuthResponse
    }
}
```

Sử dụng `GoogleIdTokenVerifier` từ thư viện google-api-client để verify.

### 3.6. Controller: thêm endpoint vào `UserController` hoặc `AuthController`

```java
@POST
@Path("/auth/google")
@Consumes(MediaType.APPLICATION_JSON)
public Response googleLogin(
        @Valid @Body GoogleLoginRequest request,
        @HeaderParam("User-Agent") String userAgent,
        @HeaderParam("X-Forwarded-For") String forwardedFor,
        @HeaderParam("X-Real-IP") String realIp
) {
    AuthResponse response = googleAuthService.authenticate(
        request.getCode(),
        request.getRedirectUri(),
        userAgent,
        extractClientIp(forwardedFor, realIp)
    );

    return Response.ok(response)
            .cookie(buildAuthCookie(response.getToken()))
            .build();
}
```

> **Lưu ý:** Endpoint này **không cần `@Authenticated`** (user chưa login).

## 4. Thay đổi FE cần thực hiện

### 4.1. Cài đặt thư viện

```bash
npm install @react-oauth/google
```

### 4.2. Wrap App với `GoogleOAuthProvider`

```jsx
import { GoogleOAuthProvider } from '@react-oauth/google';

<GoogleOAuthProvider clientId={process.env.REACT_APP_GOOGLE_CLIENT_ID}>
    <App />
</GoogleOAuthProvider>
```

### 4.3. Google Login Button

```jsx
import { useGoogleLogin } from '@react-oauth/google';

const login = useGoogleLogin({
    flow: 'auth-code',  // Authorization Code Flow
    redirectUri: 'http://localhost:3000/auth/google/callback',
    onSuccess: async (codeResponse) => {
        const res = await axios.post('/api/v1/auth/google', {
            code: codeResponse.code,
            redirectUri: 'http://localhost:3000/auth/google/callback'
        });
        // res.data.token, res.data.user
        // Cookie tự động được set bởi BE
        // Điều hướng vào app
    },
    onError: (error) => console.error(error)
});

return <button onClick={() => login()}>Đăng nhập bằng Google</button>;
```

### 4.4. Redirect callback page (nếu dùng redirect flow)

`/auth/google/callback` — trích `?code=` từ URL, POST lên BE.

## 5. JSON Contract (BE ↔ FE)

### 5.1. Request: Đăng nhập Google

```
POST /api/v1/auth/google
```

```json
{
  "code": "4/0AeaYSHB...",
  "redirectUri": "http://localhost:3000/auth/google/callback"
}
```

### 5.2. Response: Thành công

```
Status: 200 OK
Set-Cookie: token=<uuid>; Path=/; HttpOnly; SameSite=Lax; Max-Age=604800
```

```json
{
  "token": "550e8400-e29b-41d4-a716-446655440000",
  "user": {
    "id": 1,
    "fullName": "Nguyễn Văn A",
    "email": "user@gmail.com",
    "avatarUrl": "https://lh3.googleusercontent.com/a/...",
    "bio": null,
    "createdAt": "2026-05-19T10:00:00"
  },
  "isNewUser": true
}
```

> `isNewUser = true` — FE có thể hiển thị màn hình chào mừng / yêu cầu nhập username.

### 5.3. Response: Google ID đã liên kết với email khác

```
Status: 409 CONFLICT
```

```json
{
  "error": {
    "code": "GOOGLE_EMAIL_CONFLICT",
    "message": "Email này đã được đăng ký bằng phương thức khác. Vui lòng đăng nhập bằng mật khẩu để liên kết tài khoản."
  }
}
```

### 5.4. Response: Code Google không hợp lệ

```
Status: 401 UNAUTHORIZED
```

```json
{
  "error": {
    "code": "GOOGLE_AUTH_FAILED",
    "message": "Xác thực Google thất bại. Vui lòng thử lại."
  }
}
```

### 5.5. Gọi API có authentication (giữ nguyên, cookie-based)

Các request sau đó vẫn dùng cookie `token` như cũ. **Không thay đổi gì.**

## 6. So sánh với luồng login hiện tại

| | Login thường | Google OAuth |
|---|---|---|
| Endpoint | `POST /api/v1/users/login` | `POST /api/v1/auth/google` |
| Credential | email + password | Google authorization code |
| Xác thực | BCrypt.checkpw | GoogleIdTokenVerifier |
| Tạo user mới? | Không | Có (nếu chưa tồn tại) |
| Session | UUID token, cookie | UUID token, cookie |
| Response | `AuthResponse` | `AuthResponse` + `isNewUser` |

## 7. Security notes

1. **Luôn verify id_token phía BE** — không tin tưởng client
2. **Dùng Authorization Code Flow** — không dùng implicit flow (vì không an toàn)
3. **PKCE** — nếu dùng SPA, nên thêm `code_challenge` để chống CSRF
4. **Email chưa verify**: Kiểm tra `email_verified` từ Google, nếu false thì từ chối
5. **Lưu googleId** — unique, để user có thể đăng nhập lại sau này
