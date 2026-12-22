# Roll & Coaster

Open `index.html` in a browser. There is nothing to install. `npm test` runs the rules, track and balance tests.

## Rules

-   Roll two dice, up to 5 times per turn. The train drives as many spots as you roll.
-   Each roll has a speed limit: 11, 11, 10, 9 and 8. A higher roll derails the train. You lose the spots since your flag, and the rescue costs 2 visitors.
-   Hold plants a flag at the train and keeps your spots. Then the next park plays.
-   Stop in the station (50 to 53 on a track of 50) to win the round. Exactly 50 is a perfect stop and brings 10 extra visitors.
-   Drive past the station and you crash. You lose a car and visitors, and every rival wins the round.
-   After a win, pick a car (more visitors per win) or a loop (fewer visitors leave after a loss, the 2nd and 5th also make the station longer).
-   The park alone in last place starts the round and gets a station one spot longer.
-   The first park to reach the visitor goal wins. With one park, reach it in as few turns as you can.

Keys: Space rolls, H holds, 1 and 2 pick a part, Esc opens the menu.

## Files

| File | What it does |
| --- | --- |
| `js/rules.js` | All rules and the AI, no page access |
| `js/track.js` | Shape of the track |
| `js/art.js` | SVG cars, riders and rescue vehicles |
| `js/scene.js` | Draws a park |
| `js/gameUI.js` | Start screen, dice panel, cards |
| `js/game.js` | Match flow and timing |
| `js/store.js`, `js/sound.js` | Saved match, records and settings; sound effects |

# Task:

#### Start

-   [x] input field where players can set the winning
        score to change the predefined score of 100
-   [x] players can create a new game whenever they want to

#### Loop

-   [x] 2 players
-   [x] each turn, a player rolls 2 dice as many times as he wishes
-   [x] double six all his round's score gets lost
-   [x] HOLD: result will get added to his round's score
-   [x] next player's turn
-   [x] the first player to reach 100 points wins
-   [x] When over 100 in current score - a red line grows from the other side. if it touches the
        (now: the track breaks off after the station, and driving past it is a crash)
-   [ ] Fun level of coasters. If small steps or hold without move. Level goes down.
-   [ ] Level of fun brings money
-   [ ] You can buy MAX_TURNS for even more fun but this leads to coasters maintenance
-   [x] buy more coasters on one line / for now - win = coasters count (won, not bought)
-   [x] coasters means more people, means more money but have to build longer track (without money)

#### Extra:

1. [x] Add how many times the player has won the game
2. [x] Add local storage so our data will be persistent.
3. [x] Add an AI to compete against
4. [x] if you get 6 and 6 hold your event listeners for 1
   second and display a message that you got 6 and 6.
   Can be a funny gif or anything you can think of.
5. [ ] Add background music and sound effects. (sound effects are done)
6. Any other additions are welcome. Go crazy!
7. Every thrown number shows statistics of Ukrainian war

## Ideas:

crazy 3d dice throw
https://github.com/Matteas-Eden/dice-roller

nice flat dice roll
https://github.com/bkis/dice-or-die

sprite animation
https://medium.com/dailyjs/how-to-build-a-simple-sprite-animation-in-javascript-b764644244aa

super cool comics text animation and fonts effect
https://codepen.io/team/css-tricks/pen/OJRVXXG

## 2. HTML + CSS: Design

```js

```

## 3. JS: EventListeners + Visual Actions

```js
animateThrowDice() {
    // style
}
```

## Problems

fill pattern doesn't work
