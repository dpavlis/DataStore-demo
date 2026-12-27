# Data Store demo

A small web application on the REST API of the CloverDX Data Store. It shows the orders of a sample shop in a list with filters and *Load more*, and the details of an order with its comments. Its users change the status of an order and add comments.

The server side is TypeScript on Node.js, the page is plain JavaScript. There is no framework and nothing to install besides Node.js.

> **The demo has no sign-in.** Everybody who reaches it can change the orders. It therefore accepts connections only from the same computer. Add the sign-in of your organization before you open it to others.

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

2. **Create a token.** In the Server Console, open *Data Store* > *API tokens* and create a token with the access *Write*, limited to the namespace `shop`. Its owner needs the level *Write* on that namespace.

3. **Configure the demo.** Copy `.env.example` to `.env` and fill in the address of your Server and the token. Git ignores `.env`; never commit a token.

4. **Load the sample data**: 200 customers and 2,500 orders. You can repeat this; it writes the same records again.

   ```bash
   npm run sample
   ```

5. **Start the demo** and open <http://localhost:3000>.

   ```bash
   npm start
   ```

## Things to try

- Open the same order in two windows. Change its status in the first and then in the second. The second is told that the order was changed, and shows the new status.
- Start the demo with a wrong token and load the list. The page shows a sentence for the user; the log has the code and the message of the error.

## The files

| File | What it does |
|---|---|
| `store.ts` | The only file that calls the Data Store: the token, the timeout, one form for all errors |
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

The browser talks only to `server.ts`. The token stays there, because the page must not know it and the Data Store API accepts no calls from pages of other addresses. The server has a few fixed routes and passes on neither SQL nor paths from the browser.

## Removing the demo

Drop the datasets `shop.customers`, `shop.orders` and `shop.order_comments` and the namespace `shop` on the page *Data Store* of the Server Console, and revoke the token.

## License

[MIT](LICENSE)
