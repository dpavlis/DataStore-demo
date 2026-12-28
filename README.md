# Data Store demo

A small web application on the REST API of the CloverDX Data Store. It shows the orders of a sample shop in a list with filters and *Load more*, and the details of an order with its comments. Its users change the status of an order and add comments.

The server side is TypeScript on Node.js, the page is plain JavaScript. There is no framework and nothing to install besides Node.js.

The users sign in to the application with their user name and password of CloverDX Server, which the Data Store checks. The application calls with one API token that acts for its users: it names the user of each call in the header `X-Clover-Act-As`. The Data Store then applies that user's access and row policies, and its audit shows the user and the owner of the token.

> **The demo is an example.** It sees the passwords of its users, so use this way of signing in only for applications of your own organization. It accepts connections only from the same computer; before you open it to others, put it behind HTTPS with a proxy that passes on the `Host` header, limit the sign-in attempts of one address, and call the Server over HTTPS.

## What you need

- CloverDX Server with the Data Store, and a Data Store administrator for the set-up
- Node.js 22.18 or later

## Set-up

The demo uses a namespace named `shop`. If your Server already has a namespace with this name, do not run the demo against it: the sample data would be written into it.

1. **Create the datasets.** Put `shop.store.xml` into a sandbox of the Server, for example as `datastore/shop.store.xml` in the sandbox `demo`. Then apply it as a Data Store administrator; `curl` asks for the password:

   ```bash
   curl -u <administrator> -X POST \
     -H "X-Requested-By: demo" -H "Content-Type: application/json" \
     -d '{"sandbox": "demo", "path": "datastore/shop.store.xml"}' \
     https://clover.example.com/clover/api/rest/data-store/v1/namespaces/shop/definition/apply
   ```

   The answer has `"outcome": "APPLIED"`.

2. **Create a group for the users of the application**, for example `shop_app`. Give it the permission *Use the Data Store* and the level *Write* on the namespace `shop`. Make a user a member of it. That user must not be a Data Store administrator: administrators can never be named. The user signs in to the demo with their password of the Server, or of the LDAP directory the Server uses; users of SAML cannot. Where the Server is set up to create the account of an LDAP user at the first sign-in, a sign-in to the demo can create it too. The new user still needs the group, from the directory or given on the Server.

3. **Create a token.** As a Data Store administrator, open *Data Store* > *API tokens* and create a token with the access *Write*, limited to the namespace `shop`, with the group in *Act for users of groups*. Every call with it must name a user; it never acts as its owner. It is valid for 90 days at most, unless the Server sets another limit. Create a second, ordinary token with the access *Write* for the same namespace: `npm run sample` and `npm run types` use it, since they name no user. Its owner needs the level *Write* on `shop`.

4. **Configure the demo.** Copy `.env.example` to `.env` and fill in the address of your Server and both tokens. Git ignores `.env`; never commit a token. Whoever has the first token can act as every member of the group.

5. **Load the sample data**: 200 customers and 2,500 orders. You can repeat this; it writes the same records again, as the owner of the ordinary token. Then you can take `STORE_OWN_TOKEN` out of `.env`, unless you want to run `npm run types`.

   ```bash
   npm run sample
   ```

6. **Start the demo**, open <http://localhost:3000> and sign in.

   ```bash
   npm start
   ```

## Things to try

- Open the same order in two windows. Change its status in the first and then in the second. The second is told that the order was changed, and shows the new status.
- Sign in with a wrong password, or as a user who is not in the group. The page gives the same sentence for both; the audit of the Data Store shows the reason to Data Store administrators.
- Look at the page *Audit* of the menu *Data Store* as that user: it lists the calls made in that user's name.
- Stop the Server while you are signed in and change a filter. The page shows a sentence for the user; the log has the code and the message of the error.
- Start the demo with a wrong token and sign in. The page says that the application cannot sign in to its data; the log has the status and the code of the error.

## The files

| File | What it does |
|---|---|
| `store.ts` | The only file that calls the Data Store: the token, the header that names the user, the timeout, one form for all errors |
| `reading.ts` | Lists with filters and a cursor, one record, SQL, previews of slow queries, the age of a replica |
| `writing.ts` | Adding, changing and deleting records |
| `retry.ts` | Repeats a call after an error that goes away by itself |
| `server.ts` | The routes the page calls, the checks of the input, the texts for the user |
| `session.ts` | The sign-in: the check of name and password, the session and its cookie |
| `index.html`, `app.js` | The page |
| `records.ts` | The types of the records, printed by `npm run types` |
| `types.ts` | Prints those types from the schema of the datasets |
| `sample.ts` | Writes the sample data |
| `shop.store.xml` | The definition of the namespace `shop` and its datasets |

`reading.ts` and `writing.ts` also have functions that the page does not use, such as reports and previews. They are there as examples.

## How it works

The sign-in form sends name and password to `server.ts`, and `session.ts` has them checked with `POST /sign-in-checks`. A correct check starts a session, kept in the memory of the server under a random id in a cookie; it ends after 8 hours, at sign-out, and when the server restarts. The password is not kept or logged. With the default settings of the Server, after four failed attempts of a name the Data Store checks no more of them for a while, and the page says how long to wait.

`server.ts` runs each request of a session inside `signedInUser.run(login, …)`, and `store.ts` then names that user in every call. Query previews and replicas are not open in a user's name; the page uses neither, and the functions for them in `reading.ts` can be given an ordinary token.

The browser talks only to `server.ts`. The token stays there, because the page must not know it and the Data Store API accepts no calls from pages of other addresses. The server has a few fixed routes and passes on neither SQL nor paths from the browser.

## Removing the demo

Drop the datasets `shop.customers`, `shop.orders` and `shop.order_comments` and the namespace `shop` on the page *Data Store* of the Server Console, revoke both tokens and delete the group.

## License

[MIT](LICENSE)
