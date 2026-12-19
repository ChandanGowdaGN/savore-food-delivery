const API_BASE_URL = "http://127.0.0.1:5000/api";

window.apiRequest = async function (
    endpoint,
    method = "GET",
    data = null,
    token = null
) {
    const headers = {
        "Content-Type": "application/json"
    };

    if (token) {
        headers.Authorization = `Bearer ${token}`;
    }

    const options = {
        method: method,
        headers: headers
    };

    if (data !== null && method !== "GET") {
        options.body = JSON.stringify(data);
    }

    const response = await fetch(
        API_BASE_URL + endpoint,
        options
    );

    const result = await response.json();

    if (!response.ok || result.success === false) {
        throw new Error(
            result.message || "API request failed"
        );
    }

    return result;
};