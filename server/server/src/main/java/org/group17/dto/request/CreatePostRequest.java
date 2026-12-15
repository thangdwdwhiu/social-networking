package org.group17.dto.request;

import lombok.Getter;
import lombok.Setter;
import org.jboss.resteasy.reactive.RestForm;
import org.jboss.resteasy.reactive.multipart.FileUpload;

import java.util.List;

@Getter
@Setter
public class CreatePostRequest {

    @RestForm("content")
    private String content;

    @RestForm("media")
    private List<FileUpload> media;

    // Giu tuong thich voi client cu chi gui mot anh / mot video.
    @RestForm("image")
    private FileUpload image;

    @RestForm("video")
    private FileUpload video;

    @RestForm("visibility")
    private String visibility;

    /**
     * Danh sach ID nguoi duoc xem, phan tach bang dau phay (vd: "2,5,9").
     */
    @RestForm("audienceIds")
    private String audienceIds;

    /**
     * Danh sach hashtag, phan tach bang dau phay hoac khoang trang.
     */
    @RestForm("hashtags")
    private String hashtags;
}
