import api from "@/lib/api";

class PostService {

  async getAllPosts() {

    return api("/posts");
    
  }
}

export default new PostService();