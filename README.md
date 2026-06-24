# AI Quiz App

Full stack GenAI web app for Project 2.

## Features
- User signup
- User login
- Session authentication
- Gemini API quiz generation
- SQLite database persistence
- Quiz history
- Delete saved quizzes
- Responsive frontend design

## API Used
Google Gemini API.

## Database Schema
users(id, username, email, password)
quizzes(id, user_id, topic, content, created_at)

## Run Locally
npm install
npm start

## Test Login
Create an account from the signup page, then log in.
