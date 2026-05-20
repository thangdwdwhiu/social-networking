# Social Network

A full-stack social networking application with real-time messaging, friend management, news feed, notifications, and user search. Built with Next.js 16 (React) and Quarkus (Java).

---

## Tech Stack

### Frontend (`client/`)

| Technology | Purpose |
|---|---|
| **Next.js 16** (App Router) | React framework with file-based routing |
| **React 19** | UI library |
| **TypeScript** | Type safety |
| **Bootstrap 5** + **Bootstrap Icons** | UI components and icons |
| **CSS Modules** | Component-scoped styling |
| **@react-oauth/google** | Google OAuth login |
| **react-toastify** | Toast notifications |
| **js-cookie** | Cookie management |
| **WebSocket (native)** | Real-time chat, notifications, online status |

### Backend (`server/server/`)

| Technology | Purpose |
|---|---|
| **Quarkus 3** (Java 17) | Cloud-native Java framework |
| **Hibernate ORM + Panache** | JPA with active record pattern |
| **PostgreSQL** | Database |
| **Flyway** | Database migrations |
| **RESTEasy Reactive (JAX-RS)** | REST API |
| **WebSockets Next** | Real-time bidirectional communication |
| **Lombok** | Boilerplate reduction |
| **jBCrypt** | Password hashing |
| **Google API Client** | Google OAuth token verification |
| **Cloudinary** | Image upload and hosting |
| **Maven** | Build tool |

---

## Features

- **Authentication**: Email/password login and registration, Google OAuth, session management
- **News Feed**: Infinite-scrolling feed with posts, likes, comments; trending posts with HackerNews-style scoring
- **Real-time Chat**: Private 1-on-1 messaging, group chats, message history, pin conversations, search friends/strangers
- **Friendships**: Send/accept/decline friend requests, friend suggestions, friend list
- **Notifications**: Real-time notifications for likes, comments, friend requests, new posts
- **User Profiles**: Avatar, bio, friend list with search, user posts
- **Search**: Search users and posts with friendship status
- **Settings**: Update profile (avatar, name, bio), change password, manage active sessions/devices

---

## Prerequisites

- **Node.js** 18+
- **Java** 17 (JDK)
- **Maven** 3.9+ (or use `./mvnw`)
- **PostgreSQL** 14+
- A **Cloudinary** account (for image uploads)
- A **Google Cloud Console** project with OAuth 2.0 credentials

---

## Installation & Setup

### 1. Clone the repository

```bash
git clone <repo-url>
cd social-network
```

### 2. Database setup

```sql
CREATE DATABASE social_network;
```

### 3. Backend setup

```bash
cd server/server
```

Edit `src/main/resources/application-dev.yml` or set environment variables:

| Variable | Description |
|---|---|
| `DB_USER` | PostgreSQL username |
| `DB_PASS` | PostgreSQL password |
| `DB_URL` | JDBC URL (e.g., `jdbc:postgresql://localhost:5432/social_network`) |
| `GOOGLE_CLIENT_ID` | Google OAuth client ID |
| `GOOGLE_CLIENT_SECRET` | Google OAuth client secret |
| `CLOUDINARY_URL` | Cloudinary URL (`cloudinary://key:secret@cloud_name`) |

```bash
# Make sure PostgreSQL is running, then:
./mvnw quarkus:dev
```

The backend starts at `http://localhost:8080`.

### 4. Frontend setup

```bash
cd client
npm install
```

Edit `client/.env` if needed:

```env
NEXT_PUBLIC_API_URL=http://localhost:8080/api/v1
NEXT_PUBLIC_WS_URL=ws://localhost:8080/ws
NEXT_PUBLIC_GOOGLE_CLIENT_ID=your-google-client-id
```

```bash
npm run dev
```

The frontend starts at `http://localhost:3000`.

### 5. Seed data (optional)

The backend loads `import.sql` in dev mode with 5 sample users:

| Email | Password |
|---|---|
| `thang@gmail.com` | `123456` |
| `nhi@gmail.com` | `123456` |
| `thao@gmail.com` | `123456` |
| `vy@gmail.com` | `123456` |
| `tuyen@gmail.com` | `123456` |

---

## User Guide

### Authentication

1. Open `http://localhost:3000/auth`
2. Choose **Login** or **Register**
3. Log in with email/password or click **Google** for OAuth
4. After login, you are redirected to the home feed

### News Feed

- Scroll through posts from friends and followed users (infinite scroll)
- **Create a post**: Type in the box at the top and click **Đăng**
- **Like a post**: Click the heart icon
- **Comment**: Click the comment icon, type, and press Enter
- **Trending**: Visit `/` with `?sort=trending` to see popular posts

### Friendships

1. Click **Bạn bè** in the navbar or go to `/friendships`
2. **Friend Suggestions** tab shows people you may know (based on mutual friends)
3. **Lời mời đã nhận** tab shows pending requests → click **Chấp nhận** or **Từ chối**
4. **Đã gửi** tab shows your sent requests
5. Search any user from the **search bar** in the navbar, visit their profile, click **Thêm bạn bè**

### Chat

1. Click the chat icon in the navbar or go to `/chat`
2. **Start a conversation**: Use the search bar at the top of the sidebar to find any user (friend or stranger), click to start chatting
3. **Create a group**: Click the 👥 icon, name the group, select members, click **Tạo nhóm**
4. **Send a message**: Type in the input box and press Enter or click the send button
5. **Pin a conversation**: Click the chat header → click **Ghim hội thoại** — pinned chats appear at the top
6. **Group info**: Click the header to see members, add members, rename, or leave the group
7. **Private chat with a stranger**: Visit their profile → click **Nhắn tin** → a greeting will be pre-filled if you've never chatted

### Profile

1. Click your avatar in the navbar → **Trang cá nhân** or visit any user's profile
2. **Edit your profile**: Go to `/settings` to update avatar, name, bio, or password
3. **Friend list**: Shows first 6 friends; use the search bar to find more
4. **Posts**: All posts by that user are displayed in the timeline

### Notifications

- Click the bell icon in the navbar to see real-time notifications
- Notifications for: likes, comments, friend requests, new posts from friends
- Click **Đánh dấu đã đọc** to clear

### Search

- Use the search bar in the navbar to find users and posts
- User results show friendship status (Bạn bè / Người lạ / Đã gửi lời mời)

### Settings

Go to `/settings` to manage:
- **Profile**: Update avatar, full name, bio
- **Security**: Change password
- **Devices**: View and revoke active sessions

---

## API Overview

Base URL: `/api/v1`

### Authentication
| Method | Endpoint | Description |
|---|---|---|
| POST | `/users/register` | Register with email/password |
| POST | `/users/login` | Login with email/password |
| POST | `/auth/google` | Login with Google ID token |
| POST | `/users/logout` | Logout current session |
| GET | `/auth/sessions` | List active sessions |
| DELETE | `/auth/sessions/{id}` | Revoke a session |

### Posts
| Method | Endpoint | Description |
|---|---|---|
| GET | `/posts` | Feed (paginated, supports `?sort=trending`) |
| POST | `/posts` | Create a post |
| GET | `/posts/{id}` | Get post details |
| PATCH | `/posts/{id}` | Update a post |
| DELETE | `/posts/{id}` | Delete a post |
| POST | `/posts/{id}/like` | Like a post |
| POST | `/posts/{id}/unlike` | Unlike a post |
| POST | `/posts/{id}/comments` | Add a comment |
| DELETE | `/posts/{id}/comments/{cid}` | Delete a comment |

### Friendships
| Method | Endpoint | Description |
|---|---|---|
| GET | `/friendships` | Get friend list |
| GET | `/friendships/requests` | Get pending requests |
| GET | `/friendships/suggestions` | Get friend suggestions |
| POST | `/friendships/{targetUserId}` | Send friend request |
| PUT | `/friendships/{requesterId}/accept` | Accept a friend request |
| DELETE | `/friendships/{targetUserId}` | Unfriend / cancel / decline |

### Chat
| Method | Endpoint | Description |
|---|---|---|
| GET | `/chat-groups` | List chat groups |
| POST | `/chat-groups` | Create a group or private chat |
| GET | `/chat-groups/{id}/messages` | Get messages (paginated) |
| POST | `/chat-groups/{id}/messages` | Send a message |
| PATCH | `/chat-groups/{id}/name` | Rename a group |
| GET | `/chat-groups/{id}/members` | List group members |
| POST | `/chat-groups/{id}/members` | Add members |
| POST | `/chat-groups/{id}/read` | Mark as read |
| DELETE | `/chat-groups/{id}` | Leave / delete a group |
| POST | `/chat-groups/{id}/pin` | Toggle pin |

### Search
| Method | Endpoint | Description |
|---|---|---|
| GET | `/search/users?q=` | Search users by name |
| GET | `/search/posts?q=` | Search posts by content |

### Notifications
| Method | Endpoint | Description |
|---|---|---|
| GET | `/notifications` | List notifications (paginated) |
| PUT | `/notifications/{id}/read` | Mark one as read |
| PUT | `/notifications/read-all` | Mark all as read |
| DELETE | `/notifications/{id}` | Delete a notification |

---

## Project Structure

```
social-network/
├── client/                        # Next.js frontend
│   ├── src/
│   │   ├── app/                   # Pages (App Router)
│   │   │   ├── auth/              # Login / Register
│   │   │   ├── chat/              # Real-time chat
│   │   │   ├── friendships/       # Friend management
│   │   │   ├── notifications/     # Notifications
│   │   │   ├── post/              # Post detail
│   │   │   ├── profile/           # User profile
│   │   │   ├── search/            # Search
│   │   │   ├── settings/          # Account settings
│   │   │   ├── components/        # Feed, CreatePost, PostItem
│   │   │   ├── layout.tsx         # Root layout
│   │   │   └── page.tsx           # Home feed
│   │   ├── components/            # Navbar, ConditionalNavbar
│   │   ├── context/               # AuthContext, SocketContext
│   │   ├── services/              # API service layer
│   │   ├── types/                 # TypeScript types
│   │   ├── util/                  # Utilities
│   │   ├── lib/                   # API client, middleware
│   │   └── middleware.ts          # Route protection
│   └── .env                       # Environment variables
│
├── server/
│   └── server/                    # Quarkus backend
│       └── src/main/
│           ├── java/org/group17/
│           │   ├── controller/    # REST controllers (8)
│           │   ├── service/       # Business logic (8)
│           │   ├── repository/    # Data access (9)
│           │   ├── entity/        # JPA entities (10)
│           │   ├── dto/           # Request/Response DTOs
│           │   ├── security/      # Auth filter, annotations
│           │   ├── websocket/     # WebSocket handler, registry
│           │   └── exception/     # Error codes, mappers
│           └── resources/
│               ├── application*.yml   # Config
│               ├── db/migration/      # Flyway migrations (V1-V7)
│               └── import.sql         # Dev seed data
│
├── .gitignore
└── README.md
```

---

## Deployment

The app is designed for deployment on **Render**:

- **Backend**: Quarkus app with PostgreSQL. Set `QUARKUS_PROFILE=prod` and configure env vars from `env.txt`.
- **Frontend**: Next.js static export or Node.js service pointed at the production API URL.
- **Database**: Managed PostgreSQL instance on Render.
- **Migrations**: Flyway runs automatically on startup (`migrate-at-start: true`).

### Environment Variables (Production)

```env
QUARKUS_PROFILE=prod
PORT=8080
DB_USER=your_db_user
DB_PASS=your_db_password
DB_URL=jdbc:postgresql://your-host:5432/your-db
CORS_ORIGINS=https://your-frontend.com
GOOGLE_CLIENT_ID=your-google-client-id
GOOGLE_CLIENT_SECRET=your-google-client-secret
CLOUDINARY_URL=cloudinary://key:secret@cloud_name
```

For the frontend, set:

```env
NEXT_PUBLIC_API_URL=https://your-api.com/api/v1
NEXT_PUBLIC_WS_URL=wss://your-api.com/ws
NEXT_PUBLIC_GOOGLE_CLIENT_ID=your-google-client-id
```

---

## Build Commands

```bash
# Backend
cd server/server
./mvnw compile                    # Compile
./mvnw quarkus:dev                # Dev mode (hot reload)
./mvnw package                    # Production JAR
./mvnw package -Dquarkus.package.type=uber-jar  # Fat JAR

# Frontend
cd client
npm install                       # Install dependencies
npm run dev                       # Dev server
npm run build                     # Production build
npm run lint                      # Lint
```
