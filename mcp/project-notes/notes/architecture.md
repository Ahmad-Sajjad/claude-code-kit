# Architecture overview

Sample note. Acme Shop is a fictional online store.

- Frontend: Next.js app in `web/`, server components by default.
- API: NestJS service in `api/`, one module per feature (orders, products, users).
- Database: PostgreSQL, accessed only through the ORM.
- Jobs: a queue worker sends order emails and resizes product images.
- Auth: session cookie set by the API, checked by a guard on every route.
