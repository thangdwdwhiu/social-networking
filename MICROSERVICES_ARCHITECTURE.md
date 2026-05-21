# Kiến trúc Microservices — Phân tích & Lộ trình

> Tài liệu này mô tả kiến trúc hiện tại (Monolith), kiến trúc mục tiêu (Microservices),
> cách phân tách, và lộ trình triển khai chi tiết.
> Viết cho dự án Social Network (Quarkus + Next.js)

---

## 1. Kiến trúc hiện tại (Monolith)

```
┌─────────────────────────────────────────────────────┐
│                    CLIENT                           │
│           Next.js (React 19, TypeScript)            │
│   pages: chat, auth, post, profile, search, ...     │
│   services: auth, chat, post, user, friendship, ... │
│   context: AuthContext, SocketContext                │
│   lib: api.ts (fetch wrapper)                       │
└──────────────┬──────────────────────────┬───────────┘
               │ REST API (8080)          │ WS (/ws)
               ▼                          ▼
┌─────────────────────────────────────────────────────┐
│              SERVER (Quarkus 3.34.2)                 │
│                                                      │
│  ┌──────────┐ ┌──────────┐ ┌──────────┐             │
│  │Controller│ │ Service  │ │ WebSocket│             │
│  │ (REST)   │ │ (Logic)  │ │ (Global) │             │
│  └────┬─────┘ └────┬─────┘ └────┬─────┘             │
│       │            │            │                    │
│       ▼            ▼            ▼                    │
│  ┌──────────────────────────────────────┐            │
│  │           Repository (Panache)       │            │
│  └────────────────┬─────────────────────┘            │
│                   ▼                                  │
│  ┌──────────────────────────────────────┐            │
│  │         PostgreSQL (1 DB)            │            │
│  │  users, posts, messages, chat_groups │            │
│  │  notifications, friendships, etc.    │            │
│  └──────────────────────────────────────┘            │
│                                                      │
│  ┌──────────────────────────────────────┐            │
│  │         Cloudinary (images)          │            │
│  └──────────────────────────────────────┘            │
└─────────────────────────────────────────────────────┘
```

### 1.1. Package hiện tại

| Package | Chức năng |
|---------|----------|
| `controller/` | REST endpoints (Auth, Post, Chat, User, Friend, Notif, Search) |
| `service/` | Business logic (kèm `@Transactional`) |
| `repository/` | DB queries (PanacheRepository) |
| `entity/` | JPA entities (11 entities: User, Post, Comment, Like, Friendship, ChatGroup, GroupMember, Message, Notification, ChatGroupTheme, Session) |
| `websocket/` | WebSocket handler (GlobalSocket, ConnectionRegistry) |
| `security/` | Auth filter + annotation |
| `dto/` | Request/Response DTOs |
| `exception/` | AppException + ErrorCode |

### 1.2. Database: 1 PostgreSQL

11 tables trong 1 database: `users`, `posts`, `comments`, `likes`, `friendships`, `chat_groups`, `group_members`, `messages`, `notifications`, `chat_group_themes`, `sessions`.

---

## 2. Vấn đề của Monolith hiện tại

| Vấn đề | Mức độ | Mô tả |
|--------|--------|-------|
| Không scale WebSocket ngang | ❌ Cực kỳ | `ConnectionRegistry` in-memory, 2 instance không thể realtime với nhau |
| N+1 query | ❌ Cao | `getChatGroups()` ~200 SQL / request |
| File upload blocking thread | ❌ Cao | `Files.readAllBytes()` + HTTP sync trong transaction |
| 1 DB chết là toàn bộ hệ thống chết | ⚠️ Trung bình | Không isolation giữa chat, auth, feed |
| Deploy phải restart toàn bộ | ⚠️ Trung bình | Chỉnh 1 dòng code → rebuild cả app |
| Code coupling | ⚠️ Trung bình | Service gọi chéo nhau, entity sharing |
| Không tận dụng được team song song | ⚠️ Thấp | 1-2 dev là vừa, nhiều hơn là conflict |

---

## 3. Kiến trúc mục tiêu: Microservices

```
                          ┌─────────────┐
                          │   API GW    │
                          │  (nginx)    │
                          └──────┬──────┘
               ┌─────────────────┼──────────────────┐
               ▼                 ▼                   ▼
┌─────────────────────┐ ┌─────────────────┐ ┌─────────────────────┐
│   AUTH SERVICE      │ │  POST SERVICE   │ │   CHAT SERVICE      │
│   port 8081         │ │  port 8082      │ │   port 8083         │
│                     │ │                 │ │                     │
│ - Login/Register    │ │ - CRUD posts    │ │ - Messages CRUD     │
│ - OAuth Google      │ │ - Comments      │ │ - Chat groups       │
│ - Session management│ │ - Likes         │ │ - Group members     │
│ - User CRUD         │ │ - Feed/Trending │ │ - WebSocket server  │
│ - Avatar upload     │ │ - Search        │ │ - Unread count      │
└────────┬────────────┘ └────────┬────────┘ └──────────┬──────────┘
         │                       │                     │
         ▼                       ▼                     ▼
  ┌───────────┐          ┌───────────┐         ┌───────────┐
  │  Auth DB  │          │  Post DB  │         │  Chat DB  │
  │ (users,   │          │ (posts,   │         │ (messages,│
  │  sessions)│          │  comments,│         │  groups,  │
  └───────────┘          │  likes)   │         │  members) │
                         └───────────┘         └───────────┘
                                                    │
                                                    ▼
                                            ┌───────────────┐
                                            │    Redis      │
                                            │ Pub/Sub cho   │
                                            │ WebSocket     │
                                            └───────────────┘

┌──────────────────────────────────────────────────────────┐
│                   SHARED INFRASTRUCTURE                    │
│  ┌──────────┐  ┌──────────┐  ┌──────────┐  ┌──────────┐ │
│  │ Cloudinary│  │  Redis   │  │ RabbitMQ │  │  Nginx   │ │
│  │ (images)  │  │(pub/sub) │  │(notif)   │  │(reverse )│ │
│  └──────────┘  └──────────┘  └──────────┘  │ proxy/GW │ │
│                                             └──────────┘ │
└──────────────────────────────────────────────────────────┘
```

### 3.1. Luồng giao tiếp giữa các service

```
User A gửi tin nhắn cho User B:

1. POST /api/chat/messages → CHAT SERVICE (port 8083)
2. Chat Service:
   a. Validate session → gọi AUTH SERVICE (HTTP internal): GET /internal/users/validate
   b. Ghi message vào CHAT DB
   c. Publish event lên Redis channel: "chat:new:{groupId}"
3. CHAT SERVICE WebSocket đang subscribe Redis:
   - Nhận event → broadcast đến member đang kết nối trên instance này
   - Nếu member ở instance khác → instance đó nhận từ Redis → broadcast local
4. CHAT SERVICE publish lên RabbitMQ: event "notification:new"
5. NOTIFICATION consumer (có thể trong CHAT SERVICE hoặc service riêng):
   - Ghi notification vào database
   - Push notification realtime qua WebSocket nếu user online
```

### 3.2. Đường cắt service

| Service | DB tables | Lý do tách |
|---------|-----------|------------|
| **Auth** | `users`, `sessions` | Quan trọng nhất, cần isolation. OAuth + session management riêng |
| **Post** | `posts`, `comments`, `likes`, `friendships` | Feed là tính năng chính, tách để scale read riêng |
| **Chat** | `chat_groups`, `group_members`, `messages`, `chat_group_themes` | WebSocket riêng, scale ngang cần Redis pub/sub |
| **Notification** | `notifications` | Có thể gộp vào Auth ban đầu, tách sau |

### 3.3. Shared code (common library)

Các module dùng chung, đưa vào `common.jar`:

```
social-network-common/
├── src/main/java/org/group17/common/
│   ├── dto/           # DTO dùng chung: UserSummary, ApiResponse, PageResponse
│   ├── security/       # JWT util, annotation
│   ├── exception/      # AppException, ErrorCode
│   └── util/           # DateUtils, ImageUtils
├── pom.xml
```

---

## 4. Component triển khai chi tiết

### 4.1. Auth Service

**Tech stack**: Quarkus + PostgreSQL + JWT + Google OAuth

**Endpoints**:

| Endpoint | Method | Auth | Mô tả |
|----------|--------|------|-------|
| `/api/v1/auth/register` | POST | ❌ | Đăng ký |
| `/api/v1/auth/login` | POST | ❌ | Đăng nhập |
| `/api/v1/auth/google` | POST | ❌ | Google OAuth |
| `/api/v1/auth/logout` | POST | ✅ | Đăng xuất |
| `/api/v1/users/me` | GET/PUT | ✅ | Profile |
| `/api/v1/users/{id}` | GET | ✅ | User info |
| `/api/v1/users/me/avatar` | PUT | ✅ | Upload avatar |
| `/api/v1/search/users` | GET | ✅ | Tìm kiếm user |
| `/internal/users/validate` | GET | Internal | Validate session (cho service khác gọi) |
| `/internal/users/batch` | POST | Internal | Lấy batch user info |

**Database**: Auth DB riêng

```sql
-- Chỉ 2 bảng
users (id, full_name, email, password_hash, avatar_url, bio, last_seen, created_at)
sessions (id, user_id, token, device_info, is_active, expires_at, ...)
```

**Authentication flow**:

```
Service A (Post) nhận request từ client với cookie "token=xxx"
  → Service A gọi Auth Service internal: GET /internal/users/validate?token=xxx
  → Auth Service trả về: { userId: 1, fullName: "...", avatarUrl: "..." }
  → Service A cache kết quả trong 5 phút
```

Hoặc đơn giản hơn: dùng **JWT** thay vì cookie-session:
- Auth Service ký JWT chứa `userId`, `fullName`, `avatarUrl`
- Client gửi JWT trong header `Authorization: Bearer xxx`
- Các service khác verify JWT bằng shared secret (không cần gọi Auth Service)
- Hết hạn JWT thì refresh qua Auth Service

### 4.2. Post Service

**Endpoints**:

| Endpoint | Method | Auth | Mô tả |
|----------|--------|------|-------|
| `/api/v1/posts` | GET | ✅ | Feed (phân trang) |
| `/api/v1/posts` | POST | ✅ | Tạo bài viết (multipart) |
| `/api/v1/posts/{id}` | GET | ✅ | Chi tiết |
| `/api/v1/posts/{id}` | PATCH/DELETE | ✅ | Sửa/xoá |
| `/api/v1/posts/{id}/comments` | GET/POST | ✅ | Comment |
| `/api/v1/posts/{id}/comments/{cid}` | DELETE | ✅ | Xoá comment |
| `/api/v1/posts/{id}/likes` | POST/DELETE | ✅ | Like/unlike |
| `/api/v1/posts/trending` | GET | ✅ | Trending (cache 10 phút) |
| `/api/v1/search/posts` | GET | ✅ | Tìm bài viết |

**Quan trọng**: Khi tạo post thành công, publish event lên RabbitMQ:
```
Event: post.created { postId, userId, authorName }
→ Notification consumer tạo notification cho bạn bè
→ WebSocket broadcast đến bạn bè đang online
```

### 4.3. Chat Service

**Tech stack**: Quarkus + PostgreSQL + **Redis** (pub/sub cho WebSocket) + WebSocket

**WebSocket endpoint**: `ws://chat-service:8083/ws`

Trên mỗi instance Chat Service:
```
ConnectRegistry vẫn là ConcurrentHashMap in-memory (như hiện tại)
NHƯNG khi broadcast:
  1. Gửi đến các connection local
  2. Publish lên Redis channel "chat:broadcast:{groupId}"
     → Các instance khác subscribe → nhận → broadcast local
```

**REST Endpoints**:

| Endpoint | Method | Auth | Mô tả |
|----------|--------|------|-------|
| `/api/v1/chat-groups` | GET | ✅ | Danh sách nhóm |
| `/api/v1/chat-groups` | POST | ✅ | Tạo nhóm |
| `/api/v1/chat-groups/{id}/messages` | GET | ✅ | Lấy tin nhắn |
| `/api/v1/chat-groups/{id}/messages` | POST | ✅ | Gửi tin nhắn (multipart) |
| `/api/v1/chat-groups/{id}/members` | GET/POST | ✅ | Quản lý member |
| `/api/v1/chat-groups/{id}/read` | POST | ✅ | Đánh dấu đã đọc |

**Database**: Chat DB riêng

```sql
chat_groups, group_members, messages, chat_group_themes
```

**Lưu ý**: Upload ảnh trong message vẫn dùng **Cloudinary** như hiện tại. Có thể chuyển sang object storage riêng (MinIO) nếu muốn tự chủ.

### 4.4. Notification Service (Optional - có thể gộp vào Auth)

Ban đầu có thể gộp vào Auth Service. Tách riêng khi cần scale.

**Endpoints**:

| Endpoint | Method | Auth | Mô tả |
|----------|--------|------|-------|
| `/api/v1/notifications` | GET | ✅ | Lấy notification |
| `/api/v1/notifications/read-all` | POST | ✅ | Đánh dấu đã đọc |
| `/internal/notifications` | POST | Internal | Tạo notification (cho service khác gọi) |

### 4.5. API Gateway (nginx)

```nginx
upstream auth { server auth-service:8081; }
upstream post { server post-service:8082; }
upstream chat { server chat-service:8083; }

server {
    listen 80;

    # Auth endpoints
    location /api/v1/auth { proxy_pass http://auth; }
    location /api/v1/users { proxy_pass http://auth; }
    location /api/v1/search/users { proxy_pass http://auth; }

    # Post endpoints
    location /api/v1/posts { proxy_pass http://post; }
    location /api/v1/search/posts { proxy_pass http://post; }

    # Chat endpoints (REST)
    location /api/v1/chat-groups { proxy_pass http://chat; }

    # Chat WebSocket
    location /ws {
        proxy_pass http://chat;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection "upgrade";
    }

    # Client static files
    location / {
        proxy_pass http://nextjs:3000;
    }
}
```

---

## 5. Lộ trình triển khai (từng bước, an toàn)

### Phase 0: Chuẩn bị (1-2 tuần)

| Task | Chi tiết | Effort |
|------|----------|--------|
| **1.** Tách `common` module | `common.jar`: DTO chung, exception, security utils | 2 ngày |
| **2.** Chuyển từ cookie-session sang **JWT** | Thay vì validate session DB mỗi request, dùng JWT signed. Auth Service cấp JWT, các service khác verify | 3 ngày |
| **3.** Thêm Redis vào infrastructure | Redis server cho pub/sub + cache | 1 ngày |
| **4.** Viết integration test cho Monolith hiện tại | Đảm bảo không vỡ khi tách | 3 ngày |

### Phase 1: Tách Auth Service (1-2 tuần)

```
Trước: Monolith → Sau: Monolith (thiếu auth) + Auth Service
```

| Task | Chi tiết | Effort |
|------|----------|--------|
| **1.** Tạo project `auth-service` từ code hiện tại (copy entity, controller, service liên quan đến user/auth/session) | Giữ nguyên logic, chỉ sửa DB connection string | 2 ngày |
| **2.** Thêm endpoint `/internal/users/validate` + `/internal/users/batch` | Cho monolith gọi để lấy user info | 1 ngày |
| **3.** Monolith gọi Auth Service qua HTTP internal thay vì gọi DB trực tiếp | Sửa tất cả `userRepository.findById()` → gọi REST | 3 ngày |
| **4.** Deploy song song: Auth Service + Monolith (đã bỏ auth) | Test kỹ | 2 ngày |

**Rủi ro cao nhất ở Phase này**: Mỗi lần Post/Chat service cần user info, phải gọi HTTP qua mạng (tốn 1-5ms). Cache lại (JWT đã có userId, name, avatar — không cần gọi thêm).

### Phase 2: Tách Chat Service (1-2 tuần)

```
Trước: Monolith + Auth Service → Sau thêm: Chat Service
```

| Task | Chi tiết | Effort |
|------|----------|--------|
| **1.** Tạo project `chat-service` từ code chat hiện tại | Copy entity: ChatGroup, GroupMember, Message, ChatGroupTheme + service + controller | 2 ngày |
| **2.** Thêm Redis pub/sub vào WebSocket | `ConnectionRegistry.sendToUser()` kiểm tra: nếu user online local thì gửi trực tiếp, nếu không → publish Redis | 3 ngày |
| **3.** Chat DB riêng | Migration dữ liệu chat từ DB cũ sang DB mới | 1 ngày |
| **4.** Monolith bỏ code chat | Xoá controller/service/entity chat khỏi monolith | 1 ngày |
| **5.** Upload ảnh trong chat: gọi Cloudinary từ Chat Service | Giữ nguyên logic | 1 ngày |

### Phase 3: Tách Post Service (1 tuần)

Tương tự Phase 2 nhưng đơn giản hơn vì Post Service không có WebSocket.

### Phase 4: Notification (optional, 1 tuần)

Tách notification ra service riêng hoặc gộp vào Auth Service.

---

## 6. So sánh chi phí - Lợi ích

| Yếu tố | Monolith | Microservices |
|--------|----------|---------------|
| **Số lượng server** | 1 app + 1 DB + 1 client | 4 apps + 4 DB + 1 Redis + 1 client + nginx |
| **RAM ước tính** | ~512MB app + 1GB DB | ~2GB apps + 2.5GB DBs + 256MB Redis |
| **Chi phí cloud/tháng** | ~$10-20 | ~$40-80 |
| **Triển khai** | 1 Dockerfile | 5 Dockerfiles + docker-compose |
| **Scale WebSocket** | ❌ Không thể | ✅ Được (Redis pub/sub) |
| **Isolate lỗi** | ❌ 1 lỗi chết cả app | ✅ Service khác vẫn chạy |
| **Tách team làm việc** | ❌ Conflict code | ✅ Làm song song |
| **Thời gian develop feature mới** | Nhanh | Chậm hơn 30-50% |
| **Devops complexity** | Thấp | Cao |

---

## 7. Kết luận & Khuyến nghị

### Nên làm microservices khi:

- Cần **scale WebSocket ngang** (hiện tại là rào cản lớn nhất)
- Có **>= 3 dev** làm cùng lúc
- Sẵn sàng tăng budget cloud lên **2-3x**
- Có người phụ trách DevOps

### Không nên nếu:

- 1-2 dev, muốn ra tính năng nhanh
- Budget thấp, chạy 1 server nhỏ
- Chưa có ai hiểu về distributed systems

### Ưu tiên thực tế trước khi nghĩ đến Microservices:

1. ✅ **Fix N+1 query** — đã làm
2. ✅ **Tối ưu broadcast** — đã làm
3. ⬜ **Thêm Redis** — cache + WebSocket pub/sub (cần nhất)
4. ⬜ **JWT** — bỏ session DB, verify stateless
5. ⬜ **Tách DB** — chat DB riêng (bước đầu hướng tới microservices)
6. ⬜ **Sau đó mới tách service**

> Lời khuyên: Bắt đầu bằng Redis + JWT trước. Hai thứ này giải quyết 80% vấn đề scale
> mà không cần tách service. Tách service chỉ nên làm khi thực sự cần deploy độc lập.
