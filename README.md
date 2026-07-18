# Stone Paper Scissors - Modern Gaming Platform

An advanced, interactive, and intelligent Stone-Paper-Scissors gaming platform with modern UI/UX (Glassmorphism), real-time multiplayer via WebSockets, an adaptive AI opponent using Markov chains, real-time analytics, daily rewards, achievements, voice controls, and webcam hand gesture recognition.

---

## Prerequisites

Make sure you have [Node.js](https://nodejs.org/) installed:
* **macOS / Linux**: Node.js v16+
* **Windows**: Node.js v16+

---

## How to Install and Run

### 🍏 On macOS (Terminal)

1. Open your Terminal application.
2. Navigate to the project folder:
   ```bash
   cd "/Users/ashokkumar/Downloads/stone-paper-scissors"
   ```
3. Install the dependencies:
   ```bash
   npm install
   ```
4. Start the server:
   ```bash
   npm start
   ```
5. Open your browser and navigate to the address shown in the console (default is `http://localhost:3002`):
   ```text
   http://localhost:3002
   ```
   *(Note: If port 3000 is in use, the server will automatically search and bind to the next free port, such as 3001)*

---

### 🪟 On Windows (Command Prompt / PowerShell)

1. Open **Command Prompt** or **PowerShell**.
2. Navigate to the project folder:
   ```cmd
   cd "C:\path\to\stone-paper-scissors"
   ```
3. Install the dependencies:
   ```cmd
   npm install
   ```
4. Start the server:
   ```cmd
   npm start
   ```
5. Open your browser and navigate to the address shown in the console (default is `http://localhost:3002`):
   ```text
   http://localhost:3002
   ```
   *(Note: If port 3000 is in use, the server will automatically search and bind to the next free port, such as 3001)*

---

## Features Guide

1. **Multiplayer Mode**: Start the server and open two separate browser windows at `http://localhost:3000`. Log in with two different accounts, navigate to **Multiplayer**, and create a custom private room or click matchmaking to connect.
2. **Webcam Hand Gestures**: Grant camera access and follow the calibration instructions. Position your hand in the preview box:
   * **Fist** = Rock 🪨
   * **Flat Hand** = Paper 📄
   * **Index + Middle Fingers (V-Shape)** = Scissors ✂️
   * **Pinky + Ring + Middle + Index extended, Thumb out** = Spock 🖖
   * **Hand shaped like a mouth/claw** = Lizard 🦎
3. **Voice Commands**: Click the microphone icon to enable voice moves. Speak clearly: *"Rock"*, *"Paper"*, *"Scissors"*, *"Lizard"*, or *"Spock"*.
4. **Adaptive AI**: Play Single Player or Survival. Choose from Easy, Medium, Hard, and Expert. In Expert, the AI adapts dynamically using Markov Chain N-gram predictions of your tendencies, displaying real-time probabilities and hints.
5. **Replays**: After any match, click "Save Replay". Go to your Dashboard, navigate to the Replays tab, and watch the match step-by-step or download it as JSON to share.



RUN CODE IN TERMINAL 


npm install

npm start

go to this link in browser 

http://localhost:3000
