package org.group17.service;
import org.group17.entity.*;
import org.group17.exception.*;
import org.group17.repository.*;
import org.group17.testutil.WhiteBoxCase;
import org.group17.testutil.WhiteBoxTestSupport;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.*;
import org.mockito.junit.jupiter.MockitoExtension;
import java.nio.file.Path;
import java.util.*;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class PostServiceBranchWhiteBoxTest {
    @Mock PostRepository postRepository;
    @Mock UserRepository userRepository;
    @Mock LikeRepository likeRepository;
    @Mock CommentRepository commentRepository;
    @Mock CloudinaryService cloudinaryService;
    @Mock NotificationService notificationService;
    @Mock org.group17.websocket.ConnectionRegistry connectionRegistry;
    @InjectMocks PostService service;
    private Post owned(){return Post.builder().id(10L).user(User.builder().id(1L).build()).content("old").build();}
    private void found(Post p){when(postRepository.findByIdOptional(10L)).thenReturn(Optional.of(p));}

    @Test @WhiteBoxCase(id="WB-D01",title="Từ chối sửa bài khi thiếu userId",owner="DAT",target="PostService.updatePostContent",input="userId=null",expected="INVALID_SESSION trước truy vấn bài; không persist",path="requireAuthenticatedUserId: null → throw")
    void updateRequiresAuthentication(){
        assertEquals(ErrorCode.INVALID_SESSION,assertThrows(AppException.class,()->service.updatePostContent(10L,null,"new")).getErrorCode());verifyNoInteractions(postRepository);
    }
    @Test @WhiteBoxCase(id="WB-D02",title="Từ chối sửa bài không tồn tại",owner="DAT",target="PostService.updatePostContent",input="postRepository Optional.empty",expected="POST_NOT_FOUND; không persist",path="user hợp lệ → findPost empty → throw")
    void updateMissingPost(){
        assertEquals(ErrorCode.POST_NOT_FOUND,assertThrows(AppException.class,()->service.updatePostContent(10L,1L,"new")).getErrorCode());verify(postRepository,never()).persist(any(Post.class));
    }
    @Test @WhiteBoxCase(id="WB-D03",title="Người khác không sửa được bài",owner="DAT",target="PostService.requirePostOwner",input="post.user.id=1; caller=2",expected="POST_MODIFY_FORBIDDEN; content giữ old; không persist",path="owner!=null → id khác → throw")
    void updateDifferentOwner(){
        Post p=owned();found(p);assertEquals(ErrorCode.POST_MODIFY_FORBIDDEN,assertThrows(AppException.class,()->service.updatePostContent(10L,2L,"new")).getErrorCode());
        assertEquals("old",p.getContent());verify(postRepository,never()).persist(any(Post.class));
    }
    @Test @WhiteBoxCase(id="WB-D04",title="Bài thiếu tác giả bị chặn sửa",owner="DAT",target="PostService.requirePostOwner",input="post.user=null",expected="POST_MODIFY_FORBIDDEN; không NullPointerException",path="owner==null → OR ngắn mạch → throw")
    void updateNullOwner(){Post p=owned();p.setUser(null);found(p);assertEquals(ErrorCode.POST_MODIFY_FORBIDDEN,assertThrows(AppException.class,()->service.updatePostContent(10L,1L,"new")).getErrorCode());}
    @Test @WhiteBoxCase(id="WB-D05",title="Nội dung sửa null",owner="DAT",target="PostService.normalizePostContent",input="content=null; đúng tác giả",expected="VALIDATION_ERROR; nội dung cũ giữ nguyên",path="content==null → OR ngắn mạch → throw")
    void nullContentRejected(){invalidContent(null);}
    @Test @WhiteBoxCase(id="WB-D06",title="Nội dung sửa chỉ khoảng trắng",owner="DAT",target="PostService.normalizePostContent",input="content='   '; đúng tác giả",expected="VALIDATION_ERROR; nội dung cũ giữ nguyên",path="content!=null → isBlank=true → throw")
    void blankContentRejected(){invalidContent("   ");}
    private void invalidContent(String text){Post p=owned();found(p);assertEquals(ErrorCode.VALIDATION_ERROR,assertThrows(AppException.class,()->service.updatePostContent(10L,1L,text)).getErrorCode());assertEquals("old",p.getContent());verify(postRepository,never()).persist(any(Post.class));}
    @Test @WhiteBoxCase(id="WB-D07",title="Chủ bài sửa nội dung hợp lệ",owner="DAT",target="PostService.updatePostContent",input="content='  Nội dung mới  '; owner=caller=1",expected="Entity và response có Nội dung mới; persist đúng bài",path="user có → post có → owner đúng → not blank → trim → persist")
    void validUpdateTrimsAndPersists(){Post p=owned();found(p);var r=service.updatePostContent(10L,1L,"  Nội dung mới  ");assertTrue(r.isSuccess());assertEquals("Nội dung mới",r.getContent());assertEquals("Nội dung mới",p.getContent());verify(postRepository).persist(p);}
    @Test @WhiteBoxCase(id="WB-D08",title="Xóa bài không có media và thứ tự xóa dữ liệu liên quan",owner="DAT",target="PostService.deletePost",input="imageUrl=null; videoUrl=null; đúng tác giả",expected="Không gọi Cloudinary; xóa like rồi comment rồi post",path="image=false → video=false → delete phụ thuộc → delete post")
    void deleteWithoutAssets(){Post p=owned();found(p);assertTrue(service.deletePost(10L,1L).isSuccess());verifyNoInteractions(cloudinaryService);InOrder o=inOrder(likeRepository,commentRepository,postRepository);o.verify(likeRepository).deleteByPostId(10L);o.verify(commentRepository).deleteByPostId(10L);o.verify(postRepository).delete(p);}
    @Test @WhiteBoxCase(id="WB-D09",title="Xóa bài có cả ảnh và video",owner="DAT",target="PostService.deletePost",input="imageUrl=image.test; videoUrl=video.test",expected="Gọi xóa cả hai tài sản; xóa post đúng đối tượng",path="image=true → delete image → video=true → delete video → delete post")
    void deleteBothAssets(){Post p=owned();p.setImageUrl("image.test");p.setVideoUrl("video.test");found(p);service.deletePost(10L,1L);verify(cloudinaryService).deleteAsset("image.test");verify(cloudinaryService).deleteAsset("video.test");verify(postRepository).delete(p);}
    @Test @WhiteBoxCase(id="WB-D10",title="Xóa bình luận không tồn tại trong bài",owner="DAT",target="PostService.deleteComment",input="Bài có; findByIdAndPostId rỗng",expected="COMMENT_NOT_FOUND; không delete bình luận",path="post có → comment không có → throw")
    void missingComment(){found(owned());assertEquals(ErrorCode.COMMENT_NOT_FOUND,assertThrows(AppException.class,()->service.deleteComment(10L,11L,1L)).getErrorCode());verify(commentRepository,never()).delete(any(Comment.class));}
    @Test @WhiteBoxCase(id="WB-D11",title="Bình luận thiếu tác giả",owner="DAT",target="PostService.deleteComment",input="comment.user=null",expected="COMMENT_DELETE_FORBIDDEN; không delete",path="author==null → OR ngắn mạch → throw")
    void commentWithoutAuthor(){commentDenied(null);}
    @Test @WhiteBoxCase(id="WB-D12",title="Không xóa bình luận của người khác",owner="DAT",target="PostService.deleteComment",input="comment.user.id=2; caller=1",expected="COMMENT_DELETE_FORBIDDEN; không delete",path="author có → author.id khác → throw")
    void commentDifferentAuthor(){commentDenied(User.builder().id(2L).build());}
    private void commentDenied(User author){found(owned());Comment c=Comment.builder().id(11L).user(author).build();when(commentRepository.findByIdAndPostId(11L,10L)).thenReturn(Optional.of(c));assertEquals(ErrorCode.COMMENT_DELETE_FORBIDDEN,assertThrows(AppException.class,()->service.deleteComment(10L,11L,1L)).getErrorCode());verify(commentRepository,never()).delete(any(Comment.class));}
    @Test @WhiteBoxCase(id="WB-D13",title="Tác giả xóa bình luận của mình",owner="DAT",target="PostService.deleteComment",input="comment.user.id=caller=1; comment thuộc đúng bài",expected="success=true; delete đúng bình luận",path="post có → comment có → author đúng → delete")
    void deleteOwnComment(){found(owned());Comment c=Comment.builder().id(11L).user(User.builder().id(1L).build()).build();when(commentRepository.findByIdAndPostId(11L,10L)).thenReturn(Optional.of(c));assertTrue(service.deleteComment(10L,11L,1L).isSuccess());verify(commentRepository).delete(c);}
    @Test @WhiteBoxCase(id="WB-D14",title="Like lặp không tạo thêm bản ghi",owner="DAT",target="PostService.likePost",input="findByPostIdAndUserId có Like",expected="success=true; không persist Like, không tạo thông báo",path="alreadyLiked=true → bỏ qua khối tạo → return")
    void repeatedLikeDoesNotPersist(){found(owned());when(likeRepository.findByPostIdAndUserId(10L,1L)).thenReturn(Optional.of(new Like()));assertTrue(service.likePost(10L,1L).isSuccess());verify(likeRepository,never()).persist(any(Like.class));verifyNoInteractions(notificationService,userRepository);}
    @Test @WhiteBoxCase(id="WB-D15",title="Bỏ thích khi danh sách like rỗng",owner="DAT",target="PostService.unlikePost",input="listByPostIdAndUserId=[]",expected="success=true; vòng lặp xóa 0 lần",path="list empty → forEach 0 → return")
    void unlikeNoRows(){found(owned());when(likeRepository.listByPostIdAndUserId(10L,1L)).thenReturn(List.of());assertTrue(service.unlikePost(10L,1L).isSuccess());verify(likeRepository,never()).delete(any(Like.class));}
    @Test @WhiteBoxCase(id="WB-D16",title="Bỏ thích xóa đủ các bản ghi trả về",owner="DAT",target="PostService.unlikePost",input="Danh sách có hai Like khác nhau",expected="Xóa đúng cả hai; success=true",path="forEach 2 lần → return")
    void unlikeTwoRows(){found(owned());Like a=new Like(),b=new Like();when(likeRepository.listByPostIdAndUserId(10L,1L)).thenReturn(List.of(a,b));assertTrue(service.unlikePost(10L,1L).isSuccess());verify(likeRepository).delete(a);verify(likeRepository).delete(b);}
    @Test @WhiteBoxCase(id="WB-D17",title="Tạo bài không có video thì không tải lên",owner="DAT",target="PostService.createPost",input="video=null; image=null; content=Bài mới; user có; không có bạn",expected="Bài tạo thành công; videoUrl=null; không gọi Cloudinary",path="user có → nội dung hợp lệ → hasVideo=false → bỏ storePostVideo → persist")
    void absentVideo(){User u=User.builder().id(1L).sentFriendRequests(List.of()).receivedFriendRequests(List.of()).build();when(userRepository.findByIdOptional(1L)).thenReturn(Optional.of(u));var r=service.createPost(1L,"Bài mới",null,null);assertNull(r.getVideoUrl());assertEquals("Bài mới",r.getContent());verify(postRepository).persist(any(Post.class));verifyNoInteractions(cloudinaryService);}
    @Test @WhiteBoxCase(id="WB-D18",title="Video nhỏ hơn giới hạn một byte",owner="DAT",target="PostService.storePostVideo",input="clip.mp4; size=52.428.799 byte",expected="Qua nhánh kích thước; gọi uploadVideo đúng tên",path="present → extension hợp lệ → size>max=false → upload mock")
    void videoOneByteBelow(){acceptVideo(52428799L);}
    @Test @WhiteBoxCase(id="WB-D19",title="Video đúng giới hạn 50 MiB",owner="DAT",target="PostService.storePostVideo",input="clip.mp4; size=52.428.800 byte",expected="Chấp nhận; gọi uploadVideo đúng tên",path="size==max → > false → upload mock")
    void videoExactlyLimit(){acceptVideo(52428800L);}
    private void acceptVideo(long size){var f=WhiteBoxTestSupport.mockFileUpload("clip.mp4",size);WhiteBoxTestSupport.invoke(service,"storePostVideo",1L,f);verify(cloudinaryService).uploadVideo(eq(f),eq("social-network/posts"),startsWith("post-video-1-"),eq("clip.mp4"));}
    @Test @WhiteBoxCase(id="WB-D20",title="Video vượt giới hạn một byte",owner="DAT",target="PostService.storePostVideo",input="clip.mp4; size=52.428.801 byte",expected="VALIDATION_ERROR; không gọi uploadVideo",path="size>max=true → throw")
    void videoOneByteAbove(){var f=WhiteBoxTestSupport.mockFileUpload("clip.mp4",52428801L);assertEquals(ErrorCode.VALIDATION_ERROR,assertThrows(AppException.class,()->WhiteBoxTestSupport.invoke(service,"storePostVideo",1L,f)).getErrorCode());verifyNoInteractions(cloudinaryService);}
    @Test @WhiteBoxCase(id="WB-D21",title="Các điều kiện ngắn mạch của ảnh và video bài viết",owner="DAT",target="PostService.hasPostImage; PostService.hasVideo",input="Mỗi hàm: null; path null; tên null; tên trắng; size=0; đủ dữ liệu",expected="Mỗi hàm cho năm false và một true",path="Từng toán hạng AND false; toàn bộ AND true")
    void mediaPresenceAllShortCircuitBranches(){
        for(String name:List.of("hasPostImage","hasVideo")){
            assertFalse((Boolean)WhiteBoxTestSupport.invoke(service,name,new Object[]{null}));
            for(int stop=0;stop<5;stop++){
                var f=mock(org.jboss.resteasy.reactive.multipart.FileUpload.class);
                lenient().when(f.filePath()).thenReturn(stop==0?null:Path.of("fixture"));lenient().when(f.fileName()).thenReturn(stop==1?null:stop==2?" ":"a.png");lenient().when(f.size()).thenReturn(stop==3?0L:1L);
                assertEquals(stop==4,WhiteBoxTestSupport.invoke(service,name,f));
            }
        }
    }
    @Test @WhiteBoxCase(id="WB-D22",title="Danh sách người thích có trang tiếp theo",owner="DAT",target="PostService.getPostLikers",input="size=1; repository trả hai Like",expected="hasMore=true; chỉ trả một người thích",path="likes.size>size=true → subList → map")
    void likerPageHasMore(){found(owned());User a=User.builder().id(1L).fullName("A").build(),b=User.builder().id(2L).fullName("B").build();when(likeRepository.listLikersByPostId(10L,1,1)).thenReturn(List.of(Like.builder().user(a).build(),Like.builder().user(b).build()));var result=service.getPostLikers(10L,1,1);assertEquals(true,result.get("hasMore"));assertEquals(1,((List<?>)result.get("likers")).size());}
    @Test @WhiteBoxCase(id="WB-D23",title="Danh sách người thích rỗng",owner="DAT",target="PostService.getPostLikers",input="size=1; repository trả danh sách rỗng",expected="hasMore=false; likers rỗng",path="size>limit=false → map 0 phần tử")
    void emptyLikerPage(){found(owned());when(likeRepository.listLikersByPostId(10L,1,1)).thenReturn(List.of());var r=service.getPostLikers(10L,1,1);assertEquals(false,r.get("hasMore"));assertEquals(List.of(),r.get("likers"));}
    @Test @WhiteBoxCase(id="WB-D24",title="Tạo bình luận của chủ bài không tự thông báo",owner="DAT",target="PostService.createComment",input="owner=actor=1; content='  Bình luận  '",expected="Lưu nội dung Bình luận; author.id=1; flush được gọi; không tự thông báo",path="post có → user có → trim → persist/flush → owner==actor → skip notify")
    void commentByOwnerDoesNotNotifySelf(){Post p=owned();found(p);when(userRepository.findByIdOptional(1L)).thenReturn(Optional.of(p.getUser()));var r=service.createComment(10L,1L,"  Bình luận  ");assertEquals("Bình luận",r.getContent());assertEquals(1L,r.getAuthor().getId());ArgumentCaptor<Comment> cap=ArgumentCaptor.forClass(Comment.class);verify(commentRepository).persist(cap.capture());assertEquals("Bình luận",cap.getValue().getContent());verify(commentRepository).flush();verifyNoInteractions(notificationService);}
}
