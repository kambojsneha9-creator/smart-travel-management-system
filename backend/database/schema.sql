-- =========================================================================
-- SMART TRAVEL PLANNER USING AI & ML - DATABASE SCHEMA
-- Target Database: smart_travel_planner (MySQL 8.0+)
-- =========================================================================

CREATE DATABASE IF NOT EXISTS smart_travel_planner
    CHARACTER SET utf8mb4
    COLLATE utf8mb4_unicode_ci;

USE smart_travel_planner;

-- 1. Users Table
CREATE TABLE IF NOT EXISTS users (
    user_id INT AUTO_INCREMENT PRIMARY KEY,
    full_name VARCHAR(150) NOT NULL,
    email VARCHAR(191) NOT NULL UNIQUE,
    password_hash VARCHAR(255) NOT NULL,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_users_email (email)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- 2. Travel Plans Table
CREATE TABLE IF NOT EXISTS travel_plans (
    trip_id INT AUTO_INCREMENT PRIMARY KEY,
    user_id INT NOT NULL,
    destination VARCHAR(150) NOT NULL,
    number_of_days INT NOT NULL,
    budget DECIMAL(10, 2) DEFAULT NULL,
    travel_theme VARCHAR(100) DEFAULT 'Any',
    companions VARCHAR(100) DEFAULT 'Any',
    travel_pace VARCHAR(100) DEFAULT 'Any',
    generated_itinerary LONGTEXT NOT NULL,
    estimated_budget LONGTEXT DEFAULT NULL,
    source_type VARCHAR(100) DEFAULT 'Dataset Recommendation',
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(user_id) ON DELETE CASCADE,
    INDEX idx_trips_user_id (user_id),
    INDEX idx_trips_destination (destination)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- 3. Favourite Destinations Table
CREATE TABLE IF NOT EXISTS favourite_destinations (
    favourite_id INT AUTO_INCREMENT PRIMARY KEY,
    user_id INT NOT NULL,
    destination VARCHAR(150) NOT NULL,
    destination_details TEXT DEFAULT NULL,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(user_id) ON DELETE CASCADE,
    UNIQUE KEY uq_user_destination (user_id, destination),
    INDEX idx_fav_user_id (user_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- 4. Feedback and Ratings Table
CREATE TABLE IF NOT EXISTS feedback_and_ratings (
    feedback_id INT AUTO_INCREMENT PRIMARY KEY,
    user_id INT NOT NULL,
    trip_id INT DEFAULT NULL,
    destination VARCHAR(150) DEFAULT NULL,
    rating INT NOT NULL CHECK (rating BETWEEN 1 AND 5),
    review TEXT DEFAULT NULL,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(user_id) ON DELETE CASCADE,
    FOREIGN KEY (trip_id) REFERENCES travel_plans(trip_id) ON DELETE SET NULL,
    INDEX idx_feedback_user_id (user_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- 5. Chat History Table
CREATE TABLE IF NOT EXISTS chat_history (
    chat_id INT AUTO_INCREMENT PRIMARY KEY,
    user_id INT NOT NULL,
    conversation_id VARCHAR(100) NOT NULL,
    message TEXT NOT NULL,
    response TEXT NOT NULL,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(user_id) ON DELETE CASCADE,
    INDEX idx_chat_user_conv (user_id, conversation_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
