let peer;
        let connection;
        let currentCall;
        let localStream;
        let username = "";
        let isHost = false;

        const setupScreen = document.getElementById('setup-screen');
        const appScreen = document.getElementById('app-screen');
        const errorMsg = document.getElementById('setup-error');
        const messagesDiv = document.getElementById('messages');
        const statusText = document.getElementById('connection-status');
        const callControls = document.getElementById('call-controls');

        // Initialize PeerJS
        function initPeer(id) {
            peer = new Peer(id, { debug: 2 });

            peer.on('open', (id) => {
                document.getElementById('display-room-code').innerText = id;
                showApp();
            });

            // If acting as host, listen for incoming text connections
            peer.on('connection', (conn) => {
                connection = conn;
                setupConnectionListeners();
            });

            // Listen for incoming voice calls
            peer.on('call', (call) => {
                // Auto-answer the call with our own audio stream
                getAudioStream().then(stream => {
                    call.answer(stream);
                    handleCallStream(call);
                });
            });

            peer.on('error', (err) => {
                errorMsg.innerText = "Connection error: " + err.type;
                console.error(err);
            });
        }

        function createRoom() {
            username = document.getElementById('username').value.trim();
            if (!username) return alert("Please enter a name.");
            
            // Generate a random 5-character code for the room
            const roomCode = Math.random().toString(36).substring(2, 7).toUpperCase();
            isHost = true;
            initPeer(roomCode);
        }

        function joinRoom() {
            username = document.getElementById('username').value.trim();
            const roomCode = document.getElementById('room-code').value.trim().toUpperCase();
            
            if (!username || !roomCode) return alert("Please enter a name and a room code.");

            // Initialize peer without a specific ID, then connect to the host's room code
            initPeer();
            
            peer.on('open', () => {
                document.getElementById('display-room-code').innerText = roomCode;
                connection = peer.connect(roomCode);
                setupConnectionListeners();
                showApp();
            });
        }

        function setupConnectionListeners() {
            connection.on('open', () => {
                statusText.innerText = "Connected to peer!";
                statusText.style.color = "#43b581"; // Discord green
                callControls.style.display = "block";
                
                // Send a welcome message payload
                connection.send({ type: 'chat', user: 'System', text: `${username} has joined.` });
            });

            connection.on('data', (data) => {
                if (data.type === 'chat') {
                    displayMessage(data.user, data.text);
                }
            });

            connection.on('close', () => {
                statusText.innerText = "Peer disconnected.";
                statusText.style.color = "var(--red)";
                endVoiceCall();
            });
        }

        function handleChat(event) {
            if (event.key === 'Enter') {
                const input = document.getElementById('chat-input');
                const text = input.value.trim();
                if (text && connection && connection.open) {
                    displayMessage(username, text);
                    connection.send({ type: 'chat', user: username, text: text });
                    input.value = '';
                }
            }
        }

        function displayMessage(user, text) {
            const msgDiv = document.createElement('div');
            msgDiv.className = 'message';
            msgDiv.innerHTML = `<strong>${user}:</strong> <span>${text}</span>`;
            messagesDiv.appendChild(msgDiv);
            messagesDiv.scrollTop = messagesDiv.scrollHeight;
        }

        // --- Voice & Noise Cancellation Engine ---
        async function getAudioStream() {
            if (localStream) return localStream;
            
            try {
                // Request microphone access with strict Noise Cancellation constraints
                localStream = await navigator.mediaDevices.getUserMedia({
                    video: false,
                    audio: {
                        noiseSuppression: true,
                        echoCancellation: true,
                        autoGainControl: true
                    }
                });
                return localStream;
            } catch (err) {
                alert("Microphone access denied or unavailable.");
                throw err;
            }
        }

        async function startVoiceCall() {
            try {
                const stream = await getAudioStream();
                const roomCode = document.getElementById('display-room-code').innerText;
                
                // If we joined a room, we call the host. 
                // (In a 1-to-1 P2P setup, the non-host initiates the call to the room ID)
                if (!isHost) {
                    const call = peer.call(roomCode, stream);
                    handleCallStream(call);
                } else {
                    statusText.innerText = "Voice ready. Waiting for peer to call...";
                }

                document.getElementById('join-voice-btn').style.display = "none";
                document.getElementById('leave-voice-btn').style.display = "block";
            } catch (err) {
                console.error("Failed to start voice:", err);
            }
        }

        function handleCallStream(call) {
            currentCall = call;
            call.on('stream', (remoteStream) => {
                const remoteAudio = document.getElementById('remote-audio');
                remoteAudio.srcObject = remoteStream;
            });

            call.on('close', () => {
                endVoiceCall();
            });
        }

        function endVoiceCall() {
            if (currentCall) currentCall.close();
            if (localStream) {
                localStream.getTracks().forEach(track => track.stop());
                localStream = null;
            }
            document.getElementById('join-voice-btn').style.display = "block";
            document.getElementById('leave-voice-btn').style.display = "none";
            document.getElementById('remote-audio').srcObject = null;
            if (isHost) statusText.innerText = "Connected to peer!";
        }

        function showApp() {
            setupScreen.style.display = "none";
            appScreen.style.display = "flex";
            document.getElementById('display-username').innerText = username;
        }