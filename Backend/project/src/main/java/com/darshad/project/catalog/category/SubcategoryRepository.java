package com.darshad.project.catalog.category;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Optional;
import java.util.UUID;

public interface SubcategoryRepository extends JpaRepository<Subcategory, UUID> {
    Optional<Subcategory> findFirstByName(String name);
}
