// 	Representar os dados retornados pela API


using System.Text.Json.Serialization;

public class UsuarioResponse
{
    [JsonPropertyName("_id")]
    public string? Id { get; set; }

    [JsonPropertyName("message")]
    public string? Message { get; set; }
}
