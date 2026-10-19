# RIFFF Suite

A suite of tools built for and inspired by the collaborative music application [Endlesss](https://endlesss.fm).

This project interacts with the musical artifacts created by Endlesss. It covers archiving, transformation, and reuse outside of the app ecosystem. Some tools also formalize the data formats used by the app and provide an extensible interface for general use in future loop-based applications.

Central to Endlesss is the concept of an always-running 8-track retroactive looper that allows musicians to create looping musical stems that propagate to all users in the room, called a jam. These loops are added to the current musical state, replacing existing ones as necessary.

The snapshot of the current loops playing at any time is known as a 'rifff'. As the jam progresses, all rifffs are kept in the history and can be navigated and recalled at any time. The result is a long-running musical conversation that is built in real time, 24 hours a day.

Endlesss available for iOS, iPadOS, MacOS and Windows.
These tools operate on 

## Packages

- `@rifff/schemas` validates and parses Endlesss JSON documents.
- `@rifff/player` plays Endlesss-derived RIFFF objects with the Web Audio API.
- `@rifff/librifff` reads, verifies, creates, extracts, and converts `.rifff` files.
- `@rifff/librifff-web` demonstrates the libraries in a browser.




## Commands

```sh
npm install
npm run check
npm run dev
```
