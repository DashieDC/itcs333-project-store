'use strict';

const registerForm = document.getElementById('register-form');
const loginForm = document.getElementById('login-form');
const message = document.getElementById('message');
const account = document.getElementById('account');
const userInfo = document.getElementById('user-info');
const logoutButton = document.getElementById('logout-button');
const registerLink = document.getElementById('register-link');
const loginTitle = document.getElementById('login-title');

const registerTitle = document.getElementById('register-title');
const alreadyLoggedIn = document.getElementById('already-logged-in');
const loggedInInfo = document.getElementById('logged-in-info');
const registerLoginLink = document.getElementById('register-login-link');

// Display a message
function showMessage(text, isError = false) {
    if (!message) return;

    message.textContent = text;
    message.style.color = isError ? 'red' : 'green';
}

// Send a request to the API
async function sendRequest(url, method, data = null) {
    const options = {
        method: method,
        headers: {
            'Content-Type': 'application/json'
        },
        credentials: 'same-origin'
    };

    if (data !== null) {
        options.body = JSON.stringify(data);
    }

    const response = await fetch(url, options);
    const result = await response.json();

    return {
        ok: response.ok,
        data: result
    };
}

// Show or hide registration form
function updateRegisterPage(user) {
    if (!registerForm) return;

    const loggedIn = Boolean(user);

    registerForm.hidden = loggedIn;

    if (registerTitle) registerTitle.hidden = loggedIn;
    if (alreadyLoggedIn) alreadyLoggedIn.hidden = !loggedIn;
    if (registerLoginLink) registerLoginLink.hidden = loggedIn;

    if (loggedIn && loggedInInfo) {
        loggedInInfo.textContent = 'Welcome, ' + user.username + '!';
    }
}

// REGISTER
if (registerForm) {
    registerForm.addEventListener('submit', async function (event) {
        event.preventDefault();

        const username = document.getElementById('username').value.trim();
        const password = document.getElementById('password').value;

        try {
            // Check if a user is already logged in
            const currentUser = await sendRequest('/api/auth/me', 'GET');

            if (currentUser.ok) {
                updateRegisterPage(currentUser.data);
                return;
            }

            const result = await sendRequest(
                '/api/auth/register',
                'POST',
                { username, password }
            );

            if (result.ok) {
                showMessage('Account created successfully! You can now login.');
                registerForm.reset();
            } else if (result.data.error === 'USERNAME_TAKEN') {
                showMessage('This username is already taken.', true);
            } else if (result.data.error === 'VALIDATION') {
                showMessage('Please enter a username and password.', true);
            } else {
                showMessage('Registration failed.', true);
            }
        } catch (error) {
            showMessage('Could not connect to the server.', true);
        }
    });

    // Check session when registration page opens
    async function checkRegisterSession() {
        try {
            const result = await sendRequest('/api/auth/me', 'GET');
            updateRegisterPage(result.ok ? result.data : null);
        } catch (error) {
            showMessage('Could not check login status.', true);
        }
    }

    checkRegisterSession();
}

// LOGIN
if (loginForm) {
    loginForm.addEventListener('submit', async function (event) {
        event.preventDefault();

        const username = document.getElementById('username').value.trim();
        const password = document.getElementById('password').value;

        try {
            const result = await sendRequest(
                '/api/auth/login',
                'POST',
                { username, password }
            );

            if (result.ok) {
                showMessage('Login successful!');
                await loadCurrentUser();
            } else {
                showMessage('Invalid username or password.', true);
            }
        } catch (error) {
            showMessage('Could not connect to the server.', true);
        }
    });
}

// GET CURRENT USER
async function loadCurrentUser() {
    try {
        const result = await sendRequest('/api/auth/me', 'GET');

        if (result.ok) {
            if (account) account.hidden = false;
            if (loginForm) loginForm.hidden = true;
            if (registerLink) registerLink.hidden = true;
            if (loginTitle) loginTitle.hidden = true;

            if (userInfo) {
                userInfo.textContent =
                    'Welcome, ' + result.data.username + '!';
            }
        } else {
            if (account) account.hidden = true;
            if (loginForm) loginForm.hidden = false;
            if (registerLink) registerLink.hidden = false;
            if (loginTitle) loginTitle.hidden = false;
        }
    } catch (error) {
        showMessage('Could not load account information.', true);
    }
}

// LOGOUT
if (logoutButton) {
    logoutButton.addEventListener('click', async function () {
        try {
            const result = await sendRequest(
                '/api/auth/logout',
                'POST'
            );

            if (result.ok) {
                if (account) account.hidden = true;

                if (loginForm) {
                    loginForm.hidden = false;
                    loginForm.reset();
                }

                if (registerLink) registerLink.hidden = false;
                if (loginTitle) loginTitle.hidden = false;

                showMessage('You have logged out successfully.');
            } else {
                showMessage('Logout failed.', true);
            }
        } catch (error) {
            showMessage('Could not connect to the server.', true);
        }
    });
}

// Check if a user is already logged in
if (loginForm) {
    loadCurrentUser();
}
