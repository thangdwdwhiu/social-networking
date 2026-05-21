package org.group17.dto.request;

import jakarta.validation.constraints.NotBlank;
import lombok.Getter;
import lombok.Setter;
import org.jboss.resteasy.reactive.RestForm;
import org.jboss.resteasy.reactive.multipart.FileUpload;

@Getter
@Setter
public class CreatePostRequest {

    @RestForm("content")
    @NotBlank(message = "Post content is required")
    private String content;

    @RestForm("image")
    private FileUpload image;

    @RestForm("video")
    private FileUpload video;
}
