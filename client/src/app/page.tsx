import React from "react";

import styles
from "@/app/page.module.css";

import CreatePost
from "@/app/components/CreatePost";

import PostItem
from "@/app/components/PostItem";

import {
  mockUsers
} from "@/data/mockFeed";

import postService
from "@/services/post.service";
import { PostResponse } from "@/types/database";


export default async function HomePage() {



  // fetch data
  const posts =
    await postService.getAllPosts();

  return (

    <div className={styles.feedContainer}>

      <div className="container">

        <div className="row justify-content-center">

          <div className="col-12 col-md-8 col-lg-6">

            <CreatePost
             
            />
            {
              posts.length === 0 && (<div><p>Chưa có bài viết nào để hiển thị ....</p></div>)
            }

            {posts.map((postData: PostResponse) => (

              <PostItem
                key={postData.id}
                postData={postData}
                
              />

            ))}

          </div>

        </div>

      </div>

    </div>
  );
}