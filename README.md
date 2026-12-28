# Data Store demo

A small web application on the REST API of the CloverDX Data Store. It shows the orders of a sample shop in a list with filters and *Load more*, and the details of an order with its comments. Its users change the status of an order and add comments.

The server side is TypeScript on Node.js, the page is plain JavaScript. There is no framework and nothing to install besides Node.js.

The application calls with one API token that acts for its users: it names the user of each call in the header `X-Clover-Act-As`. The Data Store then applies that user's access and row policies, and its audit shows the user and the owner of the token.

> **The demo has no sign-in.** The setting `APP_USER` stands for the user of a verified session: everybody who reaches the demo works as that user. It therefore accepts connections only from the same computer. Add the sign-in of your organization before you open it to others, and take the login from its session, never from what the browser sends.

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

2. **Create a group for the users of the application**, for example `shop_app`. Give it the permission *Use the Data Store* and the level *Write* on the namespace `shop`. Make a user a member of it. That user must not be a Data Store administrator: administrators can never be named. A user of LDAP or SAML must also have signed in to the Server recently (30 days by default).

3. **Create a token.** As a Data Store administrator, open *Data Store* > *API tokens* and create a token with the access *Write*, limited to the namespace `shop`, with the group in *Act for users of groups*. Every call with it must name a user; it never acts as its owner. Create a second, ordinary token with the access *Write* for the same namespace: `npm run sample` and `npm run types` use it, since they name no user. Its owner needs the level *Write* on `shop`.

4. **Configure the demo.** Copy `.env.example` to `.env` and fill in the address of your Server, both tokens and the login of the user as `APP_USER`. Git ignores `.env`; never commit a token. Whoever has the first token can act as every member of the group.

5. **Load the sample data**: 200 customers and 2,500 orders. You can repeat this; it writes the same records again, as the owner of the ordinary token. Then you can take `STORE_OWN_TOKEN` out of `.env`.

   ```bash
   npm run sample
   ```

6. **Start the demo** and open <http://localhost:3000>.

   ```bash
   npm start
   ```

## Things to try

- Open the same order in two windows. Change its status in the first and then in the second. The second is told that the order was changed, and shows the new status.
- Start the demo with `APP_USER` set to a user who is not in the group. The page says that this user has no access; the audit of the Data Store has the reason.
- Look at the page *Audit* of the menu *Data Store* as `APP_USER`: it lists the calls made in that user's name.
- Start the demo with a wrong token and load the list. The page shows a sentence for the user; the log has the code and the message of the error.

## The files

| File | What it does |
|---|---|
| `store.ts` | The only file that calls the Data Store: the token, the header that names the user, the timeout, one form for all errors |
| `reading.ts` | Lists with filters and a cursor, one record, SQL, previews of slow queries, the age of a replica |
| `writing.ts` | Adding, changing and deleting records |
| `retry.ts` | Repeats a call after an error that goes away by itself |
| `server.ts` | The routes the page calls, the checks of the input, the texts for the user |
| `index.html`, `app.js` | The page |
| `records.ts` | The types of the records, printed by `npm run types` |
| `types.ts` | Prints those types from the schema of the datasets |
| `sample.ts` | Writes the sample data |
| `shop.store.xml` | The definition of the namespace `shop` and its datasets |

`reading.ts` and `writing.ts` also have functions that the page does not use, such as reports and previews. They are there as examples.

## How it works

`server.ts` runs each request inside `signedInUser.run(login, …)`, and `store.ts` then names that user in every call. Query previews and replicas are not open in a user's name; the page uses neither.

The browser talks only to `server.ts`. The token stays there, because the page must not know it and the Data Store API accepts no calls from pages of other addresses. The server has a few fixed routes and passes on neither SQL nor paths from the browser.

## Removing the demo

Drop the datasets `shop.customers`, `shop.orders` and `shop.order_comments` and the namespace `shop` on the page *Data Store* of the Server Console, revoke both tokens and delete the group.

## License

[MIT](LICENSE)
