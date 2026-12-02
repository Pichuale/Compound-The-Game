# Compound
A no-account classroom investment game for one host and up to 100 players. Node 20+; no dependencies or database.

## Deploy without a laptop
1. Create a GitHub repository and upload the contents of this folder (package.json must be at the repository root).
2. Sign into https://render.com and choose New > Web Service. Connect your repository.
3. Choose Node, free instance, build command `npm install`, start command `npm start`. Deploy.
4. Open the assigned onrender.com URL, create a room, project the host page, and share the join link or QR code. Players use any phone browser.

Free hosting may cold-start; open the URL before the event. All game state lives in server memory: restarting or redeploying ends all active rooms. Do not scale to multiple instances. The QR image uses an external public QR service; the manual link and code work independently. No real money is involved. No custom domain required.

## Local preview
`npm start`, then open http://localhost:3000. Use separate browser tabs to host and join. `npm test` runs a full game lifecycle test.

## Game rules
Players can join an active game before the final round finishes and start with SAR 1,000. Players with no available cash automatically pass the round, without an inactivity penalty. Players who miss three eligible rounds without submitting an investment or holding cash are removed.

Each player starts with SAR 1,000 and can choose one investment per round or hold cash. Investment amounts are deducted immediately. A lock of one round means money returns after the following round, not the current round. A zero-round lock settles at the end of the current round. Every investment matures by the end of round eight. At maturity, an independent random draw determines success or failure; success uses the stated annual interest over the simulated years, failure applies the stated principal loss. The simulated years and round lock are separate game parameters. Higher-risk investments have bigger potential gains, but failure losses and longer locks can make safer investments more attractive. Intermediate rankings value locked investments at their principal, not projected returns. Final rankings use actual cash. No financial advice or real investment predictions.
