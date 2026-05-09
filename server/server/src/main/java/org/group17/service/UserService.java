package org.group17.service;

import jakarta.enterprise.context.ApplicationScoped;
import jakarta.inject.Inject;
import jakarta.transaction.Transactional;
import org.group17.dto.request.CreateUserRequest;
import org.group17.dto.response.UserResponse;
import org.group17.entity.User;
import org.group17.repository.UserRepository;

import java.util.List;

@ApplicationScoped
public class UserService {

    @Inject
    UserRepository userRepository;

    public List<UserResponse> getAllUsers() {

        List<User> users = userRepository.listAll();


        return users.stream().map(user -> UserResponse.builder()
                .id(user.getId())
                .bio(user.getBio())
                .createdAt(user.getCreatedAt())
                .fullName(user.getFullName())
                .email(user.getEmail())
                .avatarUrl(user.getAvatarUrl())
                .build()
        ).toList();
    }
    @Transactional
    public UserResponse register(CreateUserRequest request) {

        boolean emailExists = userRepository
                .findByEmail(request.getEmail())
                .isPresent();

        if (emailExists) {
            throw new RuntimeException("Email already exists");
        }

        User user = User.builder()
                .fullName(request.getFullName())
                .email(request.getEmail())
                .passwordHash(request.getPassword()) // sau này hash BCrypt
                .avatarUrl(null)
                .bio(null)
                .build();

        userRepository.persist(user);

        return mapToResponse(user);
    }

    private UserResponse mapToResponse(User user) {

        return UserResponse.builder()
                .id(user.getId())
                .fullName(user.getFullName())
                .email(user.getEmail())
                .avatarUrl(user.getAvatarUrl())
                .bio(user.getBio())
                .createdAt(user.getCreatedAt())
                .build();
    }
}