using System;
using System.Net.Http;
using System.Threading.Tasks;
using System.Text;
using Newtonsoft.Json;
using System.Collections.Generic;

namespace DiamynPowerPointAddIn
{
    public class BackendClient : IDisposable
    {
        private HttpClient httpClient;
        private string baseUrl;
        private string username;
        private string password;

        public BackendClient(string baseUrl = "https://your-backend-url.com", string username = "", string password = "")
        {
            this.baseUrl = baseUrl;
            this.username = username;
            this.password = password;

            httpClient = new HttpClient();
            httpClient.Timeout = TimeSpan.FromSeconds(30);

            // Set up basic authentication if credentials provided
            if (!string.IsNullOrEmpty(username) && !string.IsNullOrEmpty(password))
            {
                var credentials = Convert.ToBase64String(Encoding.ASCII.GetBytes($"{username}:{password}"));
                httpClient.DefaultRequestHeaders.Authorization = new System.Net.Http.Headers.AuthenticationHeaderValue("Basic", credentials);
            }
        }

        public async Task<object> SendAutocompleteRequest(object slideData)
        {
            try
            {
                var requestData = new
                {
                    table_context = slideData,
                    message = "Analyze this PowerPoint slide content",
                    conversation_id = Guid.NewGuid().ToString(),
                    user_id = Environment.UserName
                };

                var json = JsonConvert.SerializeObject(requestData);
                var content = new StringContent(json, Encoding.UTF8, "application/json");

                var response = await httpClient.PostAsync($"{baseUrl}/autocomplete", content);
                var responseContent = await response.Content.ReadAsStringAsync();

                if (response.IsSuccessStatusCode)
                {
                    return JsonConvert.DeserializeObject(responseContent);
                }
                else
                {
                    return new
                    {
                        success = false,
                        error = $"HTTP {response.StatusCode}: {responseContent}"
                    };
                }
            }
            catch (Exception ex)
            {
                return new
                {
                    success = false,
                    error = $"Request failed: {ex.Message}"
                };
            }
        }

        public async Task<object> UploadSlideData(string slideText, List<object> tables, List<object> formatting)
        {
            try
            {
                var requestData = new
                {
                    slide_text = slideText,
                    tables = tables,
                    formatting = formatting,
                    timestamp = DateTime.UtcNow,
                    source = "PowerPoint COM Add-in"
                };

                var json = JsonConvert.SerializeObject(requestData);
                var content = new StringContent(json, Encoding.UTF8, "application/json");

                var response = await httpClient.PostAsync($"{baseUrl}/files", content);
                var responseContent = await response.Content.ReadAsStringAsync();

                if (response.IsSuccessStatusCode)
                {
                    return JsonConvert.DeserializeObject(responseContent);
                }
                else
                {
                    return new
                    {
                        success = false,
                        error = $"HTTP {response.StatusCode}: {responseContent}"
                    };
                }
            }
            catch (Exception ex)
            {
                return new
                {
                    success = false,
                    error = $"Upload failed: {ex.Message}"
                };
            }
        }

        public async Task<object> CreateConversation(string title = "PowerPoint Analysis")
        {
            try
            {
                var requestData = new
                {
                    title = title,
                    user_id = Environment.UserName,
                    source = "PowerPoint COM Add-in",
                    created_at = DateTime.UtcNow
                };

                var json = JsonConvert.SerializeObject(requestData);
                var content = new StringContent(json, Encoding.UTF8, "application/json");

                var response = await httpClient.PostAsync($"{baseUrl}/conversations", content);
                var responseContent = await response.Content.ReadAsStringAsync();

                if (response.IsSuccessStatusCode)
                {
                    return JsonConvert.DeserializeObject(responseContent);
                }
                else
                {
                    return new
                    {
                        success = false,
                        error = $"HTTP {response.StatusCode}: {responseContent}"
                    };
                }
            }
            catch (Exception ex)
            {
                return new
                {
                    success = false,
                    error = $"Conversation creation failed: {ex.Message}"
                };
            }
        }

        public async Task<object> SendMessage(string conversationId, string message, object context = null)
        {
            try
            {
                var requestData = new
                {
                    conversation_id = conversationId,
                    message = message,
                    context = context,
                    user_id = Environment.UserName,
                    timestamp = DateTime.UtcNow
                };

                var json = JsonConvert.SerializeObject(requestData);
                var content = new StringContent(json, Encoding.UTF8, "application/json");

                var response = await httpClient.PostAsync($"{baseUrl}/autocomplete", content);
                var responseContent = await response.Content.ReadAsStringAsync();

                if (response.IsSuccessStatusCode)
                {
                    return JsonConvert.DeserializeObject(responseContent);
                }
                else
                {
                    return new
                    {
                        success = false,
                        error = $"HTTP {response.StatusCode}: {responseContent}"
                    };
                }
            }
            catch (Exception ex)
            {
                return new
                {
                    success = false,
                    error = $"Message send failed: {ex.Message}"
                };
            }
        }

        public async Task<object> GenerateDocument(string templateType, object data)
        {
            try
            {
                var requestData = new
                {
                    template_type = templateType,
                    data = data,
                    user_id = Environment.UserName,
                    source = "PowerPoint COM Add-in"
                };

                var json = JsonConvert.SerializeObject(requestData);
                var content = new StringContent(json, Encoding.UTF8, "application/json");

                var response = await httpClient.PostAsync($"{baseUrl}/doc-gen", content);
                var responseContent = await response.Content.ReadAsStringAsync();

                if (response.IsSuccessStatusCode)
                {
                    return JsonConvert.DeserializeObject(responseContent);
                }
                else
                {
                    return new
                    {
                        success = false,
                        error = $"HTTP {response.StatusCode}: {responseContent}"
                    };
                }
            }
            catch (Exception ex)
            {
                return new
                {
                    success = false,
                    error = $"Document generation failed: {ex.Message}"
                };
            }
        }

        public async Task<bool> TestConnection()
        {
            try
            {
                var response = await httpClient.GetAsync($"{baseUrl}/healthz");
                return response.IsSuccessStatusCode;
            }
            catch
            {
                return false;
            }
        }

        public void SetCredentials(string username, string password)
        {
            this.username = username;
            this.password = password;

            var credentials = Convert.ToBase64String(Encoding.ASCII.GetBytes($"{username}:{password}"));
            httpClient.DefaultRequestHeaders.Authorization = new System.Net.Http.Headers.AuthenticationHeaderValue("Basic", credentials);
        }

        public void SetBaseUrl(string url)
        {
            this.baseUrl = url;
        }

        public void Dispose()
        {
            httpClient?.Dispose();
        }
    }

    // Helper classes for structured data
    public class SlideAnalysisRequest
    {
        public string SlideText { get; set; }
        public List<object> Tables { get; set; }
        public List<object> Formatting { get; set; }
        public string ConversationId { get; set; }
        public string UserId { get; set; }
        public string Message { get; set; }
    }

    public class AutocompleteResponse
    {
        public bool Success { get; set; }
        public string Response { get; set; }
        public string ConversationId { get; set; }
        public List<string> Suggestions { get; set; }
        public object Context { get; set; }
        public string Error { get; set; }
    }
}
