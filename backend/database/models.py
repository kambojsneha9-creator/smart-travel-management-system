import json
from datetime import datetime
from sqlalchemy import (
    Column, Integer, String, Float, Text, DateTime, ForeignKey, UniqueConstraint
)
from sqlalchemy.orm import relationship
from database.db import Base


class User(Base):
    __tablename__ = "users"

    user_id = Column(Integer, primary_key=True, autoincrement=True)
    full_name = Column(String(150), nullable=False)
    email = Column(String(191), unique=True, nullable=False, index=True)
    password_hash = Column(String(255), nullable=False)
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)

    # Relationships
    travel_plans = relationship("TravelPlan", back_populates="user", cascade="all, delete-orphan")
    favourites = relationship("FavouriteDestination", back_populates="user", cascade="all, delete-orphan")
    feedbacks = relationship("FeedbackRating", back_populates="user", cascade="all, delete-orphan")
    chat_history = relationship("ChatHistory", back_populates="user", cascade="all, delete-orphan")

    def to_dict(self):
        return {
            "user_id": self.user_id,
            "full_name": self.full_name,
            "email": self.email,
            "created_at": self.created_at.isoformat() if self.created_at else None
        }


class TravelPlan(Base):
    __tablename__ = "travel_plans"

    trip_id = Column(Integer, primary_key=True, autoincrement=True)
    user_id = Column(Integer, ForeignKey("users.user_id", ondelete="CASCADE"), nullable=False, index=True)
    destination = Column(String(150), nullable=False)
    number_of_days = Column(Integer, nullable=False)
    budget = Column(Float, nullable=True)
    travel_theme = Column(String(100), default="Any")
    companions = Column(String(100), default="Any")
    travel_pace = Column(String(100), default="Any")
    generated_itinerary = Column(Text, nullable=False)
    estimated_budget = Column(Text, nullable=True)
    source_type = Column(String(100), default="Dataset Recommendation")
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow, nullable=False)

    user = relationship("User", back_populates="travel_plans")
    feedbacks = relationship("FeedbackRating", back_populates="trip")

    def to_dict(self):
        itinerary_parsed = None
        budget_parsed = None
        try:
            itinerary_parsed = json.loads(self.generated_itinerary) if self.generated_itinerary else None
        except Exception:
            itinerary_parsed = self.generated_itinerary

        try:
            budget_parsed = json.loads(self.estimated_budget) if self.estimated_budget else None
        except Exception:
            budget_parsed = self.estimated_budget

        return {
            "trip_id": self.trip_id,
            "user_id": self.user_id,
            "destination": self.destination,
            "number_of_days": self.number_of_days,
            "budget": self.budget,
            "travel_theme": self.travel_theme,
            "companions": self.companions,
            "travel_pace": self.travel_pace,
            "generated_itinerary": itinerary_parsed,
            "estimated_budget": budget_parsed,
            "source_type": self.source_type,
            "created_at": self.created_at.isoformat() if self.created_at else None,
            "updated_at": self.updated_at.isoformat() if self.updated_at else None
        }


class FavouriteDestination(Base):
    __tablename__ = "favourite_destinations"

    favourite_id = Column(Integer, primary_key=True, autoincrement=True)
    user_id = Column(Integer, ForeignKey("users.user_id", ondelete="CASCADE"), nullable=False, index=True)
    destination = Column(String(150), nullable=False)
    destination_details = Column(Text, nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)

    __table_args__ = (
        UniqueConstraint("user_id", "destination", name="uq_user_destination"),
    )

    user = relationship("User", back_populates="favourites")

    def to_dict(self):
        details_parsed = None
        try:
            details_parsed = json.loads(self.destination_details) if self.destination_details else None
        except Exception:
            details_parsed = self.destination_details

        return {
            "favourite_id": self.favourite_id,
            "user_id": self.user_id,
            "destination": self.destination,
            "destination_details": details_parsed,
            "created_at": self.created_at.isoformat() if self.created_at else None
        }


class FeedbackRating(Base):
    __tablename__ = "feedback_and_ratings"

    feedback_id = Column(Integer, primary_key=True, autoincrement=True)
    user_id = Column(Integer, ForeignKey("users.user_id", ondelete="CASCADE"), nullable=False, index=True)
    trip_id = Column(Integer, ForeignKey("travel_plans.trip_id", ondelete="SET NULL"), nullable=True)
    destination = Column(String(150), nullable=True)
    rating = Column(Integer, nullable=False)
    review = Column(Text, nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)

    user = relationship("User", back_populates="feedbacks")
    trip = relationship("TravelPlan", back_populates="feedbacks")

    def to_dict(self):
        return {
            "feedback_id": self.feedback_id,
            "user_id": self.user_id,
            "user_name": self.user.full_name if self.user else "Anonymous",
            "trip_id": self.trip_id,
            "destination": self.destination,
            "rating": self.rating,
            "review": self.review,
            "created_at": self.created_at.isoformat() if self.created_at else None
        }


class ChatHistory(Base):
    __tablename__ = "chat_history"

    chat_id = Column(Integer, primary_key=True, autoincrement=True)
    user_id = Column(Integer, ForeignKey("users.user_id", ondelete="CASCADE"), nullable=False, index=True)
    conversation_id = Column(String(100), nullable=False, index=True)
    message = Column(Text, nullable=False)
    response = Column(Text, nullable=False)
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)

    user = relationship("User", back_populates="chat_history")

    def to_dict(self):
        return {
            "chat_id": self.chat_id,
            "user_id": self.user_id,
            "conversation_id": self.conversation_id,
            "message": self.message,
            "response": self.response,
            "created_at": self.created_at.isoformat() if self.created_at else None
        }
