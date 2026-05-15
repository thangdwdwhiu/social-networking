import React from "react";

import postService
from "@/services/post.service";
import { PostResponse } from "@/types/database";
import { cookies } from "next/headers";
import Feed from "@/app/components/Feed";


export default async function HomePage() {
  const cookieStore = await cookies();
  const cookieHeader = cookieStore
    .getAll()
    .map((cookie) => `${cookie.name}=${cookie.value}`)
    .join("; ");

  // fetch data
  const posts =
    await postService.getAllPosts(cookieHeader);

  return <Feed initialPosts={posts} />;
}