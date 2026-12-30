# PostPilot: AI Social Media Automation

A React dashboard for writing, scheduling and managing social media posts.

## Features
- **AI copy generator:** three editable variations by topic, platform (Instagram, Facebook, LinkedIn, X) and tone
- **Demo mode:** template-based copy, no API key needed
- **Publishing calendar:** weekly and monthly views with drag-and-drop rescheduling
- **Queue management:** filter, edit, reschedule and delete posts
- **Automation:** schedule all drafts, simulated auto-publishing, weekly repeat
- **Saved data:** posts stay in the browser after refresh (localStorage)

## Tech Stack
HTML, CSS, JavaScript, React 18 (CDN), Anthropic API

## Project Structure
```
index.html   Page shell, loads React
style.css    Layout and styling
script.js    React components and app logic
```

## How to Run
1. Keep all three files in the same folder.
2. Connect to the internet (React loads from a CDN).
3. Open `index.html` in a browser. No installation or build step is needed.

## Usage
1. Open **AI writer**, enter a topic and click **Generate posts**. Leave the API key blank for demo mode.
2. Click **Schedule** or **Save draft**.
3. Manage posts in **Queue** or **Calendar**.
4. Use **Dashboard** to see post counts and schedule all drafts.

For real AI copy, enter your Anthropic API key. It is not saved by the app.

## Limitations
- Publishing is simulated. Nothing is sent to social networks.
- Auto-publishing runs only while the app is open.
- Data is stored in one browser only.
- Calling the API from the browser is for local testing only.

## Future Improvements
- Backend server to protect the API key
- Social platform API integration and login
- Database and server-side scheduler
- Post analytics
