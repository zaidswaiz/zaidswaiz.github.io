# Zaid Waizzada

Live at [zaidswaiz.github.io](https://zaidswaiz.github.io).

## Projects

### Air string

An instrument you play in the air. The camera tracks both hands and stretches a string between them. Pinch with one hand, point with the other, and flick a finger to pluck. Hands closer together play higher. Pinch both ends and let go to leave a string hanging, then sweep a finger across several to strum.

[Play it](https://zaidswaiz.github.io/air-string/) · [How it works](https://zaidswaiz.github.io/work/air-string/) · [Code](air-string/)

Built with plain JavaScript, Canvas and Web Audio. Hand tracking is [MediaPipe](https://github.com/google-ai-edge/mediapipe) by Google, included in `air-string/v` under the Apache License 2.0.

### Lanwatch

A self-hosted network traffic analyzer for home labs. It learns what is normal, then alerts on port scans, lateral movement and DNS tunnels. Written in Python with no dependencies.

[How it works](https://zaidswaiz.github.io/work/lanwatch/) · [Code and setup guide](https://github.com/zaidswaiz/lanwatch)

### Augustus learns to fly (ongoing)

A simulated bird that will teach itself to fly, before the real one is built. The wings came first: change them and see the lift, thrust and power. The physics is checked against theory and published measurements.

[Try it](https://zaidswaiz.github.io/work/augustus/) · [Code](work/augustus/) · Tests: `node --test work/augustus/wing.test.js`

## Run it locally

```
python3 -m http.server
```

Then open http://localhost:8000. The camera only works on localhost or HTTPS.
