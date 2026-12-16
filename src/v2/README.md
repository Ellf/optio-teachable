# optio-teachable: V2 (beta), in progress

> **Status: work in progress. Nothing here is published, and there is no V2 client code yet.**
>
> - Teachable's V2 API is in **beta**. Access is by request through Teachable Support, on the Growth plan
>   and above. Routes, shapes and scopes can still change.
> - The V2 client will be **read-only (GET only)**, like v1. Write endpoints are listed below so you can see
>   the whole API, but the SDK won't call them.
> - **"Live"** means a read-only probe with a real beta key got a 200 back from that route. The probes ran
>   on 18 Aug, 11, 12 and 14 Sept 2026, with a users check on 6 Nov 2026. Teachable's public docs were
>   checked on **16 Dec 2026**.
> - The v1 client (`client.v1.*`) doesn't change at all.

## Contents

1. [Legend](#legend)
2. [Endpoint matrix: Admin API](#endpoint-matrix-admin-api)
3. [Endpoint matrix: End-user (OAuth) API](#endpoint-matrix-end-user-oauth-api)
4. [Counts](#counts)
5. [Where the sources disagree](#where-the-sources-disagree)
6. [Callouts for anyone building on V2](#callouts-for-anyone-building-on-v2)
7. [Planned structure](#planned-structure)
8. [Next steps](#next-steps)
9. [Open questions for Teachable](#open-questions-for-teachable)

## Legend

**V2 status**

| Mark | Meaning |
|---|---|
| ✅ | Live: returned 200 on a beta key (date in the notes) |
| 🔒 | The route exists but the key didn't have the scope. Got a 403 `insufficient_scopes`, which names the scope it needs |
| 📄 | In the docs or spec, but not probed yet |
| ❌ | Probed and got a 404 `no Route matched`, so there's no such route |
| 🅱 | Marked "Beta" in Teachable's docs, on top of the API being in beta as a whole |

**In SDK columns**

| Value | Meaning |
|---|---|
| yes | `optio-teachable` v1 wraps it today |
| no (write) | Writes to the school. Not in the SDK, because it's read-only by design |
| no | A read the v1 SDK doesn't wrap |
| planned | A GET the V2 client will wrap |
| later | A GET in the End-user API, planned once the admin client is done |

**Path shorthand.** All V2 admin paths start with `/v2`. In the tables `{c}` = `course_id`,
`{l}` = `lecture_id`, `{s}` = `section_id`, `{q}` = `quiz_id`, `{u}` = `user_id`, `{dd}` = `digital_download_id`,
`{pc}` = `product_collection_id`. v1 paths start with `/v1`.

## Endpoint matrix: Admin API

Base URL `https://developers.teachable.com`, `apiKey` header.

### School and products

| Operation | v1 endpoint | In v1 SDK | V2 endpoint | V2 status | In V2 SDK | Notes |
|---|---|---|---|---|---|---|
| School theme (customizations) | — | — | `GET /v2/customizations` | ✅ | planned | Single object, no `meta`. Read-only: no PUT or PATCH in the docs |
| List all products (any type) | — | — | `GET /v2/products` | ✅ | planned | Every type returns the same fields; `type` is the only way to tell them apart. No type filter |
| Get any product by id | — | — | `GET /v2/products/{id}` | ❌ | — | No type-agnostic detail route. Use the typed route |

### Users

| Operation | v1 endpoint | In v1 SDK | V2 endpoint | V2 status | In V2 SDK | Notes |
|---|---|---|---|---|---|---|
| List users | `GET /users` | yes (`users.getList`) | `GET /v2/users` | ✅ | planned | |
| Find user by email | `GET /users?email=` | yes (`users.getByEmail`) | `GET /v2/users?email=` | ✅ (6 Nov) | planned | |
| List authors | — | — | `GET /v2/users?role=author` | ✅ (14 Sept) | planned | Comes from a docs recipe, not a reference page. Author rows carry `author_bio_id` |
| Get user | `GET /users/{u}` | yes (`users.getById`) | `GET /v2/users/{u}` | ✅ (6 Nov) | planned | Has no `notes` or `tags` (v1 returned tags). See callouts |
| Create user | `POST /users` | no (write) | `POST /v2/users` | ✅ (6 Nov) | no (write) | |
| Update user | `PATCH /users/{u}` | no (write) | `PATCH /v2/users/{u}` | ✅ (6 Nov) | no (write) | |
| Delete user | — | — | `DELETE /v2/users/{u}` | 📄 | no (write) | Needs `users:delete` |
| User's quiz responses (flat) | — | — | `GET /v2/users/{u}/quiz-responses` | ✅ (18 Aug) 🅱 | planned | The biggest win over v1. See callouts |
| User's purchases | — | — | `GET /v2/users/{u}/purchases` | 🔒 `transactions:read` 🅱 | planned | |
| List user sessions | — | — | `GET /v2/users/{u}/sessions` | 📄 | planned | |
| Revoke all sessions | — | — | `DELETE /v2/users/{u}/sessions` | 📄 | no (write) | |
| Revoke one session | — | — | `DELETE /v2/users/{u}/sessions/{session_id}` | 📄 | no (write) | |

### Courses

| Operation | v1 endpoint | In v1 SDK | V2 endpoint | V2 status | In V2 SDK | Notes |
|---|---|---|---|---|---|---|
| List courses | `GET /courses` | yes (`courses.getList`) | `GET /v2/products/courses` | ✅ | planned | Courses now sit under `/products` |
| Get course | `GET /courses/{c}` | yes (`courses.getById`) | `GET /v2/products/courses/{c}` | 📄 | planned | Spec has `author_bio` (with a nullable `user_id`) on the detail. Not confirmed live |
| Create course | — | — | `POST /v2/products/courses` | 📄 | no (write) | Needs an `author_bio_id` |
| Update course | — | — | `PATCH /v2/products/courses/{c}` | 📄 | no (write) | |
| Delete course | — | — | `DELETE /v2/products/courses/{c}` | 📄 | no (write) | In the 18 Aug spec, **not** in the current docs |
| Course comments | — | — | `GET /v2/products/courses/{c}/comments` | ✅ | planned | |
| Compliance settings | — | — | `GET /v2/products/courses/{c}/compliance` | ✅ | planned | Single object, no `meta`. Nested `requirements` and `certificate_settings` |
| Update compliance | — | — | `PATCH /v2/products/courses/{c}/compliance` | 📄 | no (write) | |
| User's course progress | `GET /courses/{c}/progress?user_id=` | yes (`courses.getProgress`) | `GET /v2/products/courses/{c}/users/{u}/progress` | 📄 | planned | Gives a percentage per section only |

### Sections and lectures

| Operation | v1 endpoint | In v1 SDK | V2 endpoint | V2 status | In V2 SDK | Notes |
|---|---|---|---|---|---|---|
| List sections | (nested in course detail) | yes, via `getById` | `GET …/courses/{c}/sections` | ✅ | planned | Sections are a resource of their own in V2 |
| Get section | — | — | `GET …/courses/{c}/sections/{s}` | 📄 | planned | |
| Create section | — | — | `POST …/courses/{c}/sections` | 📄 | no (write) | |
| Reorder sections | — | — | `PUT …/courses/{c}/sections` | 📄 | no (write) | |
| Update section | — | — | `PATCH …/courses/{c}/sections/{s}` | 📄 | no (write) | |
| Replace section | — | — | `PUT …/courses/{c}/sections/{s}` | 📄 | no (write) | |
| Create lecture in section | — | — | `POST …/courses/{c}/sections/{s}/lectures` | 📄 | no (write) | |
| Reorder lectures in section | — | — | `PUT …/courses/{c}/sections/{s}/lectures` | 📄 | no (write) | |
| List lectures | — | — | `GET …/courses/{c}/lectures` | ✅ | planned | |
| Get lecture | `GET /courses/{c}/lectures/{l}` | yes (`courses.getLecture`) | `GET …/courses/{c}/lectures/{l}` | 📄 | planned | |
| Update lecture | — | — | `PATCH …/courses/{c}/lectures/{l}` | 📄 | no (write) | |
| Delete lecture | — | — | `DELETE …/courses/{c}/lectures/{l}` | 📄 | no (write) | |
| List lecture content (attachments) | (nested in lecture) | yes, via `getLecture` | `GET …/lectures/{l}/attachments` | 📄 | planned | |
| Get lecture content item | — | — | `GET …/lectures/{l}/attachments/{attachment_id}` | 📄 | planned | |
| Create, reorder, update, delete content | — | — | `POST`, `PUT`, `PATCH`, `DELETE …/lectures/{l}/attachments[/{id}]` | 📄 | no (write) | Four operations |
| Lecture video | `GET /courses/{c}/lectures/{l}/videos/{video_id}` | yes (`courses.getVideo`) | `GET …/lectures/{l}/videos/{video_id}` | 📄 | planned | |
| List lecture comments | — | — | `GET …/lectures/{l}/comments` | 📄 | planned | |
| Create, moderate, delete comment | — | — | `POST`, `PATCH`, `DELETE …/lectures/{l}/comments[/{comment_id}]` | 📄 | no (write) | Three operations. DELETE is new since the spec |
| Get lecture completion for a user | — | — | `GET …/lectures/{l}/users/{u}/completion` | 📄 | planned | |
| Mark lecture complete | `POST /courses/{c}/lectures/{l}/mark_complete` | no (write) | `PUT …/lectures/{l}/users/{u}/completion` | 📄 | no (write) | |
| Mark lecture not complete | — | — | `DELETE …/lectures/{l}/users/{u}/completion` | 📄 | no (write) | New: v1 couldn't undo a completion |

### Quizzes

| Operation | v1 endpoint | In v1 SDK | V2 endpoint | V2 status | In V2 SDK | Notes |
|---|---|---|---|---|---|---|
| List lecture quizzes | `GET /courses/{c}/lectures/{l}/quizzes` | yes (`courses.getQuizIds`) | `GET …/lectures/{l}/quizzes` | 📄 🅱 | planned | |
| Get quiz | `GET …/quizzes/{q}` | yes (`courses.getQuiz`) | `GET …/lectures/{l}/quizzes/{q}` | 📄 🅱 | planned | Correct answers moved: `correct_answers: string[]` became `correct_answer_id: string[]`, and `answers` became `{id, text}[]` |
| Quiz responses (all users, one quiz) | `GET …/quizzes/{q}/responses` | yes (`courses.getQuizResponses`) | `GET …/lectures/{l}/quizzes/{q}/responses` | 📄 🅱 | planned | Single object, **no pagination declared**. Could be huge on a popular quiz |
| Create quiz | — | — | `POST …/lectures/{l}/quizzes` | 📄 | no (write) | In the 18 Aug spec, **not** in the current docs |
| Replace quiz | — | — | `PUT …/lectures/{l}/quizzes/{q}` | 📄 | no (write) | In the 18 Aug spec, **not** in the current docs |
| Delete quiz | — | — | `DELETE …/lectures/{l}/quizzes/{q}` | 📄 🅱 | no (write) | |

The flat per-user route, `GET /v2/users/{u}/quiz-responses`, is under [Users](#users).

### Enrolments

The same enrolment shape (`{ user: { id, href }, status, enrolled_at, expires_at }`) comes back for every product
type. The `enrollments:*` scopes cover all product types, not only courses.

| Operation | v1 endpoint | In v1 SDK | V2 endpoint | V2 status | In V2 SDK | Notes |
|---|---|---|---|---|---|---|
| List course enrolments | `GET /courses/{c}/enrollments` | yes (`courses.getEnrolments`) | `GET …/courses/{c}/enrollments` | ✅ | planned | |
| Get a user's course enrolment | — | — | `GET …/courses/{c}/enrollments/{u}` | 📄 | planned | |
| Enrol in course | `POST /enroll` | no (write) | `PUT …/courses/{c}/enrollments/{u}` | ✅ (Sept) | no (write) | An **upsert**, not a create. There's no POST |
| Update course enrolment | — | — | `PATCH …/courses/{c}/enrollments/{u}` | 📄 | no (write) | |
| Unenrol from course | `POST /unenroll` | no (write) | `DELETE …/courses/{c}/enrollments/{u}` | ✅ (Sept) | no (write) | |

### Digital downloads

| Operation | v1 endpoint | In v1 SDK | V2 endpoint | V2 status | In V2 SDK | Notes |
|---|---|---|---|---|---|---|
| List digital downloads | — | — | `GET /v2/products/digital-downloads` | ✅ (12 Sept) | planned | Was 🔒 `digital-downloads:read` in Aug |
| Get digital download | — | — | `GET …/digital-downloads/{dd}` | 📄 | planned | |
| Create, update, delete | — | — | `POST`, `PATCH`, `DELETE …/digital-downloads[/{dd}]` | 📄 | no (write) | Three operations |
| List attachments | — | — | `GET …/digital-downloads/{dd}/attachments` | ✅ (12 Sept) | planned | Redirect-type attachments have a null filename and size, and a `url` |
| Get attachment | — | — | `GET …/digital-downloads/{dd}/attachments/{attachment_id}` | 📄 | planned | |
| Create, delete attachment | — | — | `POST`, `DELETE …/attachments[/{id}]` | 📄 | no (write) | All attachments on a download must be the same kind |
| List enrolments | — | — | `GET …/digital-downloads/{dd}/enrollments` | ✅ (Aug, Sept) | planned | |
| Get a user's enrolment | — | — | `GET …/digital-downloads/{dd}/enrollments/{u}` | 📄 | planned | |
| Enrol, unenrol | — | — | `PUT`, `DELETE …/digital-downloads/{dd}/enrollments/{u}` | 📄 | no (write) | |

### Product collections (bundles)

| Operation | v1 endpoint | In v1 SDK | V2 endpoint | V2 status | In V2 SDK | Notes |
|---|---|---|---|---|---|---|
| List collections | — | — | `GET /v2/products/product-collections` | ✅ (12 Sept) | planned | `/v2/products/collections` is ❌. The segment is `product-collections` |
| Get collection | — | — | `GET …/product-collections/{pc}` | 📄 | planned | |
| Create, update, replace, delete | — | — | `POST`, `PATCH`, `PUT`, `DELETE …/product-collections[/{pc}]` | 📄 | no (write) | Four operations |
| Products in collection | — | — | `GET …/product-collections/{pc}/products` | ✅ (12 Sept) | planned | Ignored `per_page` when probed |
| Add, remove product | — | — | `POST …/products`, `DELETE …/products/{product_type}/{product_id}` | 📄 | no (write) | |
| List collection enrolments | — | — | `GET …/product-collections/{pc}/enrollments` | ✅ (12 Sept) | planned | |
| Get a user's collection enrolment | — | — | `GET …/product-collections/{pc}/enrollments/{u}` | 📄 | planned | |
| Enrol, upsert, unenrol | — | — | `PUT`, `PATCH`, `DELETE …/enrollments/{u}` | 📄 | no (write) | DELETE also cancels any subscription |

### Memberships and coaching

Neither has a reference page. They show up only in the docs' recipes and as upload types.

| Operation | v1 endpoint | In v1 SDK | V2 endpoint | V2 status | In V2 SDK | Notes |
|---|---|---|---|---|---|---|
| Get membership | — | — | `GET /v2/products/memberships` | 🔒 `memberships:read` | planned | The recipe shows `PATCH` with no id, so it looks like one membership per school |
| Update membership | — | — | `PATCH /v2/products/memberships` | 📄 (recipe) | no (write) | |
| Coaching products | — | — | `GET /v2/products/coaching` | 🔒 `coaching:read` | planned | A guessed route, but the 403 shows it exists. `type` is `creator_product` |
| Create coaching product | — | — | `POST /v2/products/coaching` | 📄 (recipe) | no (write) | Needs an author's `author_bio_id` |

### Commerce: pricing plans, coupons, purchases, transactions

The docs mark all of these as Beta.

| Operation | v1 endpoint | In v1 SDK | V2 endpoint | V2 status | In V2 SDK | Notes |
|---|---|---|---|---|---|---|
| List pricing plans | `GET /pricing_plans` (school-wide) | yes (`pricingPlans.getList`) | `GET /v2/products/{product_type}/{product_id}/pricing-plans` | 🔒 `pricing-plans:read` 🅱 | planned | Per product, not school-wide. The first route keyed by product type. Probed for courses, digital downloads, collections and coaching |
| Get pricing plan | `GET /pricing_plans/{id}` | yes (`pricingPlans.getById`) | `GET …/pricing-plans/{plan_id}` | 📄 🅱 | planned | |
| Create, update, delete plan | — | — | `POST`, `PATCH`, `DELETE …/pricing-plans[/{plan_id}]` | 📄 🅱 | no (write) | DELETE is a soft delete |
| List coupons | — | — | `GET /v2/products/coupons` | 🔒 `coupons:read` 🅱 | planned | With no product context it returns only school-wide coupons |
| Get coupon | — | — | `GET /v2/products/coupons/{coupon_id}` | 📄 🅱 | planned | |
| Create, update, delete coupon | — | — | `POST`, `PATCH`, `DELETE …/coupons[/{coupon_id}]` | 📄 🅱 | no (write) | DELETE archives (unpublishes) the coupon |
| List purchases | — | — | `GET /v2/purchases` | 🔒 `transactions:read` 🅱 | planned | Date filters allow at most a 90-day window |
| Get purchase | — | — | `GET /v2/purchases/{purchase_id}` | 📄 🅱 | planned | |
| List transactions | `GET /transactions` | yes (`transactions.getList`) | `GET /v2/transactions` | 🔒 `transactions:read` 🅱 | planned | Charges, refunds, chargebacks and fees. 90-day maximum window |
| Get transaction | — | — | `GET /v2/transactions/{transaction_id}` | 📄 🅱 | planned | |
| Refund transaction | — | — | `POST /v2/transactions/{transaction_id}/refund` | 📄 🅱 | no (write) | Moves money. Seen in the docs in Sept 2026, not in the 16 Dec index |

### Webhooks and uploads

| Operation | v1 endpoint | In v1 SDK | V2 endpoint | V2 status | In V2 SDK | Notes |
|---|---|---|---|---|---|---|
| List webhooks | `GET /webhooks` | yes (`webhooks.getList`) | — | — | — | The V2 docs cover webhooks only in guides. No V2 webhook endpoints. Keep using v1 |
| Webhook events | `GET /webhooks/{id}/events` | yes (`webhooks.getEvents`) | — | — | — | As above |
| Get upload credentials | — | — | `POST /v2/uploads` | 📄 | no (write) | Returns pre-signed credentials for an outside storage host (Transloadit). 20 GB max, valid for 1 hour |

## Endpoint matrix: End-user (OAuth) API

This API acts as the signed-in student, with `Authorization: Bearer <OAuth token>`. **None of it has been probed:
everything is 📄.** All of it is "later" in the SDK. v1 has a smaller OAuth API under `/v1/current_user/…`, which the
v1 SDK doesn't wrap.

Paths below start with `/v2/current_user` (as in the 18 Aug spec). The docs' page slugs say `current-user`, but they
turn every underscore into a hyphen, so they don't settle which is right. Check this on the first probe.

| Operation | v1 OAuth endpoint | V2 endpoint | V2 status | In V2 SDK |
|---|---|---|---|---|
| My profile | `GET /current_user/me` | `GET …/me` | 📄 | later |
| Update my profile | — | `PATCH …/me` | 📄 | no (write) |
| Revoke my token | — | `DELETE …/token` | 📄 | no (write) |
| My products (all types) | — | `GET …/products` | 📄 | later |
| My courses | `GET /current_user/courses` | `GET …/products/courses` | 📄 | later |
| My course | `GET /current_user/courses/{c}` | `GET …/products/courses/{c}` | 📄 | later |
| Certificate metadata | — | `GET …/courses/{c}/certificates` | 📄 | later |
| Course comments | — | `GET …/courses/{c}/comments` | 📄 | later |
| Course completion | — | `GET …/courses/{c}/completion` | 📄 | later |
| Course progress | `GET /current_user/courses/{c}/progress` | `GET …/courses/{c}/progress` | 📄 | later |
| Sections | — | `GET …/courses/{c}/sections` | 📄 | later |
| Lectures in section | — | `GET …/courses/{c}/sections/{s}/lectures` | 📄 | later |
| Lecture | `GET /current_user/courses/{c}/lectures/{l}` | `GET …/courses/{c}/lectures/{l}` | 📄 | later |
| Lecture attachments | — | `GET …/lectures/{l}/attachments` | 📄 | later |
| Lecture comments | — | `GET …/lectures/{l}/comments` | 📄 | later |
| Create, edit, delete my comment | — | `POST`, `PATCH`, `DELETE …/lectures/{l}/comments[/{id}]` | 📄 | no (write) |
| Lecture completion | — | `GET …/lectures/{l}/completion` | 📄 | later |
| Mark lecture complete or not | `POST /current_user/courses/{c}/lectures/{l}/mark_complete` | `PUT`, `DELETE …/lectures/{l}/completion` | 📄 | no (write) |
| Lecture video | `GET /current_user/courses/{c}/lectures/{l}/videos/{video_id}` | `GET …/lectures/{l}/videos/{video_id}` | 📄 | later |
| Quizzes in lecture | — | `GET …/lectures/{l}/quizzes` | 📄 🅱 | later |
| Quiz | — | `GET …/quizzes/{q}` | 📄 🅱 | later |
| My quiz responses | — | `GET …/quizzes/{q}/responses` | 📄 🅱 | later |
| Submit, update quiz response | — | `POST …/responses`, `PUT …/responses/{response_id}` | 📄 🅱 | no (write) |
| My digital downloads | — | `GET …/products/digital-downloads` | 📄 | later |
| My digital download | — | `GET …/digital-downloads/{dd}` | 📄 | later |
| Digital download attachments | — | `GET …/digital-downloads/{dd}/attachments` | 📄 | later |
| My collections | — | `GET …/products/product-collections` | 📄 | later |
| My collection | — | `GET …/product-collections/{pc}` | 📄 | later |
| Products in my collection | — | `GET …/product-collections/{pc}/products` | 📄 | later |
| My purchase | — | `GET …/purchases/{purchase_id}` | 📄 🅱 | later |
| My transactions | — | `GET …/transactions` | 📄 🅱 | later |
| My transaction | — | `GET …/transactions/{transaction_id}` | 📄 🅱 | later |

New in the docs since the 18 Aug spec: collections (3) and purchases and transactions (3). The End-user quiz endpoint
still returns no correct answers, so you can't grade a quiz on the student's device from the End-user API alone.

## Counts

Each method and path counts once. Admin covers the 97 operations in Teachable's docs index, plus 3 that are only in
the 18 Aug spec, the refund route, the 2 memberships and 2 coaching routes from the recipes, and the 2 routes that
returned 404.

| | Admin | End-user |
|---|---|---|
| ✅ Live (reads) | 17 | 0 |
| ✅ Live (writes, tested by hand) | 4 | 0 |
| 🔒 Exists, needs a scope | 7 | 0 |
| 📄 Documented, not probed | 77 | 36 |
| ❌ No route (404) | 2 | — |
| **Total** | **107** | **36** |

Admin reads (GET): 49 in total, of which 17 are live, 7 are 🔒, 23 are 📄 and 2 are ❌. The live reads count `?email=` and
`?role=author` on `GET /v2/users` as part of that one operation.

## Where the sources disagree

| Topic | What the docs say | What the probes found or the spec says |
|---|---|---|
| Auth header | The guides say `apiKey:`. The recipes and the Uploads page show `Authorization: Bearer` | Only `apiKey` works. Bearer with an API key gets a **401** |
| Rate limit | Docs prose said 100 a minute in Sept. The 16 Dec index doesn't mention one | The `ratelimit-limit` header says **360**, and that's what we saw |
| 403 body | The Quickstart example shows a top-level `error_code` | Live bodies are `{ "error": { "code": "insufficient_scopes", "message": "Missing required scopes: …" } }` |
| Commerce routes | Documented, marked Beta | Teachable's beta contact called them "under development" in Sept 2026, but they exist and return 🔒 403s for their scopes, even on the second key, which was issued "with the correct scopes" |
| Delete course, create and replace quiz | Not in the 16 Dec docs index | In the 18 Aug spec. Dropped, or just missing from the index? |
| Memberships and coaching | Recipes only, no reference pages | The routes exist (🔒 403s that name `memberships:read` and `coaching:read`) |
| `GET /v2/users?role=author` | Recipe only | ✅ Live |
| Kong headers | The spec marks `X-Consumer-Custom-ID` and `X-Credential-Identifier` required on all 57 admin operations | The gateway adds them itself. Requests work with or without them, and a junk value changed nothing. Clients must not send them |
| End-user path | The page slugs say `current-user` | The spec says `current_user`. Unconfirmed (see above) |
| Scope list | The spec lists the scopes the beta needs, but doesn't mention `enrollments:create` | `enrollments:create` is granted but doesn't seem to gate anything (enrolment is a PUT) |
| Course author | Teachable said courses will also return the author's `user_id`, with no field name or date | The 18 Aug spec already has `author_bio.user_id` (nullable) on the course detail. Not checked live |

## Callouts for anyone building on V2

1. **Auth.** Admin API: `apiKey: <key>` header, same as v1, so existing keys and key handling carry over.
   `Authorization: Bearer <key>` gets a 401. The End-user API uses OAuth Bearer tokens. Its spec's `servers` is just
   `/`, so it may be served from the school's own domain rather than `developers.teachable.com`. Unconfirmed.
2. **Two error shapes.** Gateway (Kong) rejections, such as a bad key or an unknown route:
   `{ "message", "request_id" }`. Application rejections, such as validation or scopes:
   `{ "error": { "code", "message", "details" } }`. Code that reads `body.error.code` gets `undefined` on the most
   common failures. The SDK will fold both into one error type.
3. **404 vs 403 tells you whether a route exists.** A gateway 404 `no Route matched with those values` means there's
   no such route. A 403 `insufficient_scopes` means the route exists, and the message names the scope you need. Scope
   names follow the URL segment, with hyphens: `digital-downloads:read`, `pricing-plans:read`.
4. **Envelopes.** Lists are `{ data: [...], meta }`. Single objects are `{ data: {...} }` with **no `meta` key**.
   Fields often come back present but `null` (`description`, `image_url`, `author_name`, several `brand_*` fields,
   all of `compliance.requirements`), so types will be **nullable, not optional**. Products, courses and sections
   carry `href` links.
5. **Pagination.** Still `page` and `per_page` (default 25, max 100), but `meta` is now
   `{ page, per_page, total_pages, total_count }`. v1's `total` becomes `total_count`. Ten operations add `sort_by` and
   `sort_direction`, and six add `created_after` and `created_before`.
6. **Rate limit: 360 requests a minute.** Every response carries `ratelimit-limit`, `ratelimit-remaining` and
   `ratelimit-reset`, plus `x-request-id`. The SDK should slow down before it runs out and put `x-request-id` on thrown
   errors, because that's what Teachable support asks for. Walking one course tree costs
   1 + sections + 2 × lectures requests, and Teachable has said there won't be a whole-curriculum endpoint.
7. **Product type names drift.** Never derive one name from another; look them up in a table.

   | `type` in API | Spec schema | URL segment | Admin UI | Read scope |
   |---|---|---|---|---|
   | `course` | `course` | `courses` | Course | `courses:read` |
   | `digital_product` | `digital_download` | `digital-downloads` | Digital Download | `digital-downloads:read` |
   | `product_collection` | `product_collection` | `product-collections` | Bundle | `product-collections:read` |
   | `membership` | — | `memberships` | Membership | `memberships:read` |
   | `creator_product` | — | `coaching` (pricing plans, recipe) | Coaching | `coaching:read` |

8. **Enrolment is a `PUT` upsert**, `PUT …/enrollments/{user_id}`, where v1 had `POST /enroll` and `POST /unenroll`.
   Not tested yet: whether re-enrolling reuses the record or adds a new one. (In v1, each grant adds a new record and
   progress is kept.) Not in the SDK anyway, since it's a write.
9. **402 Payment Required** is declared on 13 operations: the route exists but the school's plan doesn't include it.
   None turned up in probing, but the client has to handle it.
10. **No user `notes` or `tags` in V2.** Users can't be created with them and responses don't include them. v1
    returned tags. Reported to Teachable in Nov 2026, no reply yet. Anything that depends on tags stays on v1 for now.
11. **Data oddities** (not blockers):
    - `/v2/products` gives nearly every product the same `created_at`, which looks like a backfill. Use the typed
      lists for dates.
    - A collection came back with `is_published: true` and `status: "unpublished"` together.
    - Collection products ignore `per_page`.
    - An enrolment's `sale.href` needs `transactions:read` to follow, so without that scope it's a dead link.
    - Redirect-type download attachments have a null filename and size.
12. **Don't send the Kong headers.** `X-Consumer-Custom-ID` and `X-Credential-Identifier` are added by the gateway.
    The spec describes the gateway-to-backend hop, so codegen run on it as published makes every operation demand
    them. Clean the spec first: strip those two headers and attach the `api_key` security scheme to each operation.
13. **The spec is stale.** The OpenAPI files are dated 18 Aug 2026 (57 admin and 30 end-user operations). The docs
    now list 97 and 36. Teachable treats docs.teachable.com as the source of truth (`/v2/llms.txt`, and add `.md` to
    any docs URL for markdown).
14. **Quiz responses: two routes that behave differently.** The flat `GET /v2/users/{u}/quiz-responses` is
    paginated, has 7 filters and embeds course, lecture, quiz and `grade` in each row. Answers are opt-in with
    `include_answers=true`. The nested `…/quizzes/{q}/responses` route is a single object with no pagination. The SDK
    will make the flat one the main way in.

## Planned structure

```
src/
  http/        shared fetch, auth header, retries and rate-limit pacing, one error type for both V2 shapes
  v1/          the existing client, unchanged
  v2/
    admin/     apiKey auth, GET operations only
    enduser/   OAuth Bearer, GET operations only (later)
```

- `client.v2` sits alongside `client.v1`. It's a separate client, not an extension of v1, because every response
  shape, most paths and the enrolment semantics differ.
- Types come from `openapi-typescript` run on the **cleaned** spec (Kong headers stripped, `api_key` attached),
  checked against live responses. Zod schemas stay tolerant: open strings plus lists of known values, and nullable
  fields rather than optional ones.
- **GET only.** It's a "safe" SDK that never writes to a school. Adding opt-in writes later (a separate client or
  a flag) would be non-breaking, so this choice doesn't close anything off.
- It ships as a beta (prerelease tag) when it's ready. v1's exports and behaviour don't change.

## Next steps

1. Move the HTTP layer into `src/http/` with no change to v1 behaviour, and prove it with the existing tests.
2. Admin client, first wave: the ✅ reads (customizations, products, courses, sections, lectures, comments,
   compliance, enrolments, users, quiz responses, digital downloads, collections).
3. Second wave: the 📄 reads (details, progress, completion, sessions, quizzes, videos), each probed before it
   ships.
4. Commerce, memberships and coaching once Teachable grants the scopes.
5. End-user client after that, once its host and path are confirmed.

## Open questions for Teachable

1. `transactions:read`, `coupons:read`, `pricing-plans:read`, `memberships:read` and `coaching:read`: can beta keys
   have them?
2. Are user `notes` and `tags` coming to V2?
3. Delete course, create quiz and replace quiz are in the Aug spec but not the current docs. Were they removed?
4. Where is the End-user API served (school domain or `developers.teachable.com`), and is the path `current_user` or
   `current-user`?
5. Is there an undocumented cap on the unpaginated nested quiz responses route?
6. What's the field name for the course author's `user_id`, and is it on the list as well as the detail?
7. Does `enrollments:create` gate anything?
8. Will there be V2 webhook endpoints, or is v1 the place for webhooks?
9. Will an up-to-date OpenAPI spec be published?
