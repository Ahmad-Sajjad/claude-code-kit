# API conventions

Sample note for the example MCP server.

- Routes are plural nouns: `/orders`, `/products/:id`.
- Every request body has a DTO with validation. Unknown fields are rejected.
- Errors return `{ "error": "code", "message": "text for humans" }`.
- Lists are paginated with `?page=` and `?limit=` (max 100).
- Never return password hashes or internal IDs of other users.
