# Deploying Acme Shop

Sample note for the project-notes MCP server. Everything here is made up.

## Steps

1. Merge to `main`. CI runs tests and builds the Docker image.
2. CI deploys to staging automatically. Check the smoke tests on the staging dashboard.
3. Promote to production from the release page. Deploys run between 10:00 and 16:00 only.

## Rollback

- Use the "Roll back" button on the release page. It redeploys the previous image in about 2 minutes.
- Database migrations are not rolled back automatically. Write a new migration instead.
- After a rollback, post in the team channel and open an incident note.
