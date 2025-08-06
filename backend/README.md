# Backend API for Campus Safety Application

This project is a Node.js backend for a campus safety application that provides incident reporting and user management functionalities. It is built using Express.js and connects to a MongoDB database.

## Project Structure

```
backend
├── src
│   ├── controllers          # Contains the logic for handling requests
│   │   ├── incidentController.js
│   │   └── userController.js
│   ├── models               # Defines the data models
│   │   ├── incident.js
│   │   └── user.js
│   ├── routes               # Contains the route definitions
│   │   ├── incidentRoutes.js
│   │   └── userRoutes.js
│   ├── app.js               # Entry point of the application
│   └── config               # Configuration files
│       └── db.js
├── package.json             # NPM package configuration
└── README.md                # Project documentation
```

## Setup Instructions

1. **Clone the repository:**
   ```
   git clone <repository-url>
   cd backend
   ```

2. **Install dependencies:**
   ```
   npm install
   ```

3. **Configure the database:**
   Update the `src/config/db.js` file with your MongoDB connection string.

4. **Run the application:**
   ```
   npm start
   ```

5. **API Endpoints:**
   - **User Routes:**
     - `POST /api/users/register` - Register a new user
     - `POST /api/users/login` - User login
     - `GET /api/users/profile` - Get user profile

   - **Incident Routes:**
     - `POST /api/incidents` - Create a new incident
     - `GET /api/incidents` - Retrieve all incidents
     - `GET /api/incidents/:id` - Retrieve a specific incident
     - `PUT /api/incidents/:id` - Update an incident
     - `DELETE /api/incidents/:id` - Delete an incident

## Usage Guidelines

- Ensure that MongoDB is running before starting the application.
- Use Postman or any API client to test the endpoints.
- Refer to the individual controller files for detailed information on request handling and response formats.

## License

This project is licensed under the MIT License.