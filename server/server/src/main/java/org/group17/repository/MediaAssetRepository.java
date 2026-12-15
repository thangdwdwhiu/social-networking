package org.group17.repository;

import io.quarkus.hibernate.orm.panache.PanacheRepository;
import jakarta.enterprise.context.ApplicationScoped;
import org.group17.entity.MediaAsset;

import java.util.Optional;

@ApplicationScoped
public class MediaAssetRepository implements PanacheRepository<MediaAsset> {

    public Optional<MediaAsset> findByAnyUrl(String url) {
        if (url == null || url.isBlank()) return Optional.empty();
        return find("localUrl = ?1 or cloudinaryUrl = ?1", url).firstResultOptional();
    }
}
