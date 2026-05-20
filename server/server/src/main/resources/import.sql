-- Dev/test seed data for PostgreSQL.
-- Password for every sample user: password123
-- Active cookie tokens:
--   an.nguyen@example.com:   0f5c4ed2-6b1a-4f9c-9d1a-000000000001
--   binh.tran@example.com:   0f5c4ed2-6b1a-4f9c-9d1a-000000000002
--   chi.le@example.com:      0f5c4ed2-6b1a-4f9c-9d1a-000000000003

insert into users (id, full_name, email, password_hash, avatar_url, bio, created_at) values
(1, 'An Nguyen', 'an.nguyen@example.com', '$2a$10$je4d89tH6QIRJkDPLVwq/uUcMNmP/zpsIMrtl/4F2v6LsH2LJdJkm', 'https://i.pravatar.cc/150?img=1', 'Product designer who likes clean interfaces and weekend coffee walks.', current_timestamp - interval '16 days'),
(2, 'Binh Tran', 'binh.tran@example.com', '$2a$10$je4d89tH6QIRJkDPLVwq/uUcMNmP/zpsIMrtl/4F2v6LsH2LJdJkm', 'https://i.pravatar.cc/150?img=2', 'Backend developer building reliable services for social products.', current_timestamp - interval '15 days'),
(3, 'Chi Le', 'chi.le@example.com', '$2a$10$je4d89tH6QIRJkDPLVwq/uUcMNmP/zpsIMrtl/4F2v6LsH2LJdJkm', 'https://i.pravatar.cc/150?img=3', 'Community manager sharing product updates and event recaps.', current_timestamp - interval '13 days'),
(4, 'Dung Pham', 'dung.pham@example.com', '$2a$10$je4d89tH6QIRJkDPLVwq/uUcMNmP/zpsIMrtl/4F2v6LsH2LJdJkm', 'https://i.pravatar.cc/150?img=4', 'Mobile engineer, photo hobbyist, and early morning runner.', current_timestamp - interval '10 days'),
(5, 'Ha Vo', 'ha.vo@example.com', '$2a$10$je4d89tH6QIRJkDPLVwq/uUcMNmP/zpsIMrtl/4F2v6LsH2LJdJkm', 'https://i.pravatar.cc/150?img=5', 'Data analyst exploring growth loops and user retention.', current_timestamp - interval '8 days')
on conflict (id) do update set
full_name = excluded.full_name,
email = excluded.email,
password_hash = excluded.password_hash,
avatar_url = excluded.avatar_url,
bio = excluded.bio,
created_at = excluded.created_at;

insert into posts (id, user_id, content, image_url, created_at) values
(1, 1, 'Polished the new profile header today. The smaller controls make the activity stream easier to scan.', 'https://picsum.photos/seed/social-post-1/900/600', current_timestamp - interval '6 days'),
(2, 2, 'Finished session cleanup and active-device handling for the API. Next step is wiring the feed endpoints.', null, current_timestamp - interval '5 days 8 hours'),
(3, 3, 'Community meetup notes are live. We collected a lot of feedback about private chat and notifications.', 'https://picsum.photos/seed/social-post-3/900/600', current_timestamp - interval '4 days 4 hours'),
(4, 4, 'Testing image uploads with a slower network profile. Retry copy still needs a little work.', 'https://picsum.photos/seed/social-post-4/900/600', current_timestamp - interval '3 days 2 hours'),
(5, 5, 'Retention looks better when the first feed has comments from real connections instead of empty states.', null, current_timestamp - interval '2 days 5 hours'),
(6, 1, 'Small update: compact cards, clearer comment spacing, and better read state for notifications.', 'https://picsum.photos/seed/social-post-6/900/600', current_timestamp - interval '1 day')
on conflict (id) do update set
user_id = excluded.user_id,
content = excluded.content,
image_url = excluded.image_url,
created_at = excluded.created_at;

insert into friendships (id, requester_id, addressee_id, status, created_at) values
(1, 1, 2, 'accepted', current_timestamp - interval '14 days'),
(2, 1, 3, 'accepted', current_timestamp - interval '12 days'),
(3, 2, 4, 'accepted', current_timestamp - interval '9 days'),
(4, 5, 1, 'pending', current_timestamp - interval '2 days'),
(5, 4, 3, 'pending', current_timestamp - interval '1 day 6 hours'),
(6, 5, 2, 'blocked', current_timestamp - interval '18 hours')
on conflict (id) do update set
requester_id = excluded.requester_id,
addressee_id = excluded.addressee_id,
status = excluded.status,
created_at = excluded.created_at;

insert into comments (id, post_id, user_id, content, created_at) values
(1, 1, 2, 'The tighter spacing reads much better on laptop screens.', current_timestamp - interval '5 days 22 hours'),
(2, 1, 3, 'I like that the avatar and name stay visually connected.', current_timestamp - interval '5 days 18 hours'),
(3, 2, 1, 'Nice. The cookie session flow should make local testing simpler.', current_timestamp - interval '5 days 3 hours'),
(4, 3, 5, 'The private chat feedback was very clear in the survey too.', current_timestamp - interval '3 days 20 hours'),
(5, 4, 2, 'Retry state is important, especially on mobile data.', current_timestamp - interval '2 days 18 hours'),
(6, 5, 3, 'Agreed. A seeded feed is much easier to evaluate.', current_timestamp - interval '2 days 1 hour'),
(7, 6, 4, 'Notification read state looks ready for a first pass.', current_timestamp - interval '20 hours'),
(8, 6, 5, 'Comment spacing feels calmer now.', current_timestamp - interval '16 hours')
on conflict (id) do update set
post_id = excluded.post_id,
user_id = excluded.user_id,
content = excluded.content,
created_at = excluded.created_at;

insert into likes (id, post_id, user_id, created_at) values
(1, 1, 2, current_timestamp - interval '5 days 23 hours'),
(2, 1, 3, current_timestamp - interval '5 days 20 hours'),
(3, 1, 5, current_timestamp - interval '5 days 12 hours'),
(4, 2, 1, current_timestamp - interval '5 days'),
(5, 2, 4, current_timestamp - interval '4 days 22 hours'),
(6, 3, 1, current_timestamp - interval '4 days'),
(7, 3, 5, current_timestamp - interval '3 days 22 hours'),
(8, 4, 2, current_timestamp - interval '2 days 20 hours'),
(9, 5, 3, current_timestamp - interval '2 days'),
(10, 6, 2, current_timestamp - interval '18 hours'),
(11, 6, 4, current_timestamp - interval '15 hours')
on conflict (id) do update set
post_id = excluded.post_id,
user_id = excluded.user_id,
created_at = excluded.created_at;

insert into chat_groups (id, name, is_private, created_at) values
(1, 'Chat_1_2', true, current_timestamp - interval '11 days'),
(2, 'Chat_1_3', true, current_timestamp - interval '10 days'),
(3, 'Product Squad', false, current_timestamp - interval '7 days'),
(4, 'Community Launch', false, current_timestamp - interval '3 days')
on conflict (id) do update set
name = excluded.name,
is_private = excluded.is_private,
created_at = excluded.created_at;

insert into group_members (id, group_id, user_id, role, joined_at) values
(1, 1, 1, 'member', current_timestamp - interval '11 days'),
(2, 1, 2, 'member', current_timestamp - interval '11 days'),
(3, 2, 1, 'member', current_timestamp - interval '10 days'),
(4, 2, 3, 'member', current_timestamp - interval '10 days'),
(5, 3, 1, 'admin', current_timestamp - interval '7 days'),
(6, 3, 2, 'member', current_timestamp - interval '7 days'),
(7, 3, 4, 'member', current_timestamp - interval '6 days 20 hours'),
(8, 3, 5, 'member', current_timestamp - interval '6 days 18 hours'),
(9, 4, 3, 'admin', current_timestamp - interval '3 days'),
(10, 4, 5, 'member', current_timestamp - interval '2 days 22 hours')
on conflict (id) do update set
group_id = excluded.group_id,
user_id = excluded.user_id,
role = excluded.role,
joined_at = excluded.joined_at;

insert into messages (id, group_id, sender_id, content, created_at) values
(1, 1, 1, 'Binh, can you check the session cookie behavior after login?', current_timestamp - interval '4 days 6 hours'),
(2, 1, 2, 'Checked it. The API returns the token cookie and the response body token.', current_timestamp - interval '4 days 5 hours 45 minutes'),
(3, 2, 3, 'The meetup recap is ready for the feed.', current_timestamp - interval '3 days 19 hours'),
(4, 2, 1, 'Great. I will add it near the top so comments have context.', current_timestamp - interval '3 days 18 hours 30 minutes'),
(5, 3, 2, 'I pushed the active session query changes.', current_timestamp - interval '2 days 8 hours'),
(6, 3, 4, 'Mobile layout looks stable with the seeded posts.', current_timestamp - interval '2 days 7 hours 20 minutes'),
(7, 3, 5, 'Metrics dashboard can use these users for smoke testing.', current_timestamp - interval '2 days 6 hours'),
(8, 4, 3, 'Please review the notification copy before the demo.', current_timestamp - interval '1 day 9 hours'),
(9, 4, 5, 'Done. The friend request item reads clearly.', current_timestamp - interval '1 day 8 hours 40 minutes')
on conflict (id) do update set
group_id = excluded.group_id,
sender_id = excluded.sender_id,
content = excluded.content,
created_at = excluded.created_at;

insert into notifications (id, receiver_id, actor_id, type, target_id, is_read, created_at) values
(1, 1, 2, 'like', 1, true, current_timestamp - interval '5 days 23 hours'),
(2, 1, 3, 'comment', 1, true, current_timestamp - interval '5 days 18 hours'),
(3, 2, 1, 'comment', 2, false, current_timestamp - interval '5 days 3 hours'),
(4, 3, 1, 'like', 3, false, current_timestamp - interval '4 days'),
(5, 1, 5, 'friend_request', 4, false, current_timestamp - interval '2 days'),
(6, 4, 2, 'comment', 4, true, current_timestamp - interval '2 days 18 hours'),
(7, 1, 4, 'comment', 6, false, current_timestamp - interval '20 hours'),
(8, 2, 5, 'friend_request', 6, true, current_timestamp - interval '18 hours')
on conflict (id) do update set
receiver_id = excluded.receiver_id,
actor_id = excluded.actor_id,
type = excluded.type,
target_id = excluded.target_id,
is_read = excluded.is_read,
created_at = excluded.created_at;

insert into sessions (id, user_id, token, device_info, ip_address, is_active, expires_at, last_active_at, created_at) values
(1, 1, '0f5c4ed2-6b1a-4f9c-9d1a-000000000001', 'Chrome on Windows', '127.0.0.1', true, current_timestamp + interval '7 days', current_timestamp - interval '10 minutes', current_timestamp - interval '2 hours'),
(2, 2, '0f5c4ed2-6b1a-4f9c-9d1a-000000000002', 'Edge on Windows', '127.0.0.2', true, current_timestamp + interval '7 days', current_timestamp - interval '25 minutes', current_timestamp - interval '3 hours'),
(3, 3, '0f5c4ed2-6b1a-4f9c-9d1a-000000000003', 'Safari on macOS', '127.0.0.3', true, current_timestamp + interval '7 days', current_timestamp - interval '1 hour', current_timestamp - interval '4 hours'),
(4, 4, '0f5c4ed2-6b1a-4f9c-9d1a-000000000004', 'Safari on iPhone', '127.0.0.4', false, current_timestamp - interval '1 day', current_timestamp - interval '2 days', current_timestamp - interval '9 days')
on conflict (id) do update set
user_id = excluded.user_id,
token = excluded.token,
device_info = excluded.device_info,
ip_address = excluded.ip_address,
is_active = excluded.is_active,
expires_at = excluded.expires_at,
last_active_at = excluded.last_active_at,
created_at = excluded.created_at;

insert into myentity (id, field) values
(1, 'field-1'),
(2, 'field-2'),
(3, 'field-3')
on conflict (id) do update set
field = excluded.field;

select setval(pg_get_serial_sequence('users', 'id'), (select coalesce(max(id), 1) from users), true);
select setval(pg_get_serial_sequence('posts', 'id'), (select coalesce(max(id), 1) from posts), true);
select setval(pg_get_serial_sequence('friendships', 'id'), (select coalesce(max(id), 1) from friendships), true);
select setval(pg_get_serial_sequence('comments', 'id'), (select coalesce(max(id), 1) from comments), true);
select setval(pg_get_serial_sequence('likes', 'id'), (select coalesce(max(id), 1) from likes), true);
select setval(pg_get_serial_sequence('chat_groups', 'id'), (select coalesce(max(id), 1) from chat_groups), true);
select setval(pg_get_serial_sequence('group_members', 'id'), (select coalesce(max(id), 1) from group_members), true);
select setval(pg_get_serial_sequence('messages', 'id'), (select coalesce(max(id), 1) from messages), true);
select setval(pg_get_serial_sequence('notifications', 'id'), (select coalesce(max(id), 1) from notifications), true);
select setval(pg_get_serial_sequence('sessions', 'id'), (select coalesce(max(id), 1) from sessions), true);
alter sequence if exists myentity_seq restart with 4;

-- Add last_read_at to group_members for unread count tracking
do $$
begin
    if not exists (select 1 from information_schema.columns where table_name = 'group_members' and column_name = 'last_read_at') then
        alter table group_members add column last_read_at timestamp;
    end if;
end $$;
