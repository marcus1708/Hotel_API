// Concentrar as requisições HTTP relacionadas aos usuários


using RestSharp;

public class UsuarioService
{
    private readonly RestClient _client;

    public UsuarioService()
    {
        var options = new RestClientOptions(
            "http://localhost:3333"
        );

        _client = new RestClient(options);
    }

    // POST - Criar usuário
    public async Task<RestResponse> CriarUsuario(object usuario)
    {
        var request = new RestRequest(
            "/usuarios",
            Method.Post
        );

        request.AddJsonBody(usuario);

        return await _client.ExecuteAsync(request);
    }

    // GET - Consultar usuário por ID
    public async Task<RestResponse> BuscarUsuario(string id)
    {
        var request = new RestRequest(
            $"/usuarios/{id}",
            Method.Get
        );

        return await _client.ExecuteAsync(request);
    }

    // PUT - Atualizar usuário
    public async Task<RestResponse> AtualizarUsuario(
        string id,
        object usuario
    )
    {
        var request = new RestRequest(
            $"/usuarios/{id}",
            Method.Put
        );

        request.AddJsonBody(usuario);

        return await _client.ExecuteAsync(request);
    }

    // PATCH - Atualizar parcialmente
    public async Task<RestResponse> AtualizarParcialmente(
        string id,
        object dados
    )
    {
        var request = new RestRequest(
            $"/usuarios/{id}",
            Method.Patch
        );

        request.AddJsonBody(dados);

        return await _client.ExecuteAsync(request);
    }

    // DELETE - Excluir usuário
    public async Task<RestResponse> ExcluirUsuario(string id)
    {
        var request = new RestRequest(
            $"/usuarios/{id}",
            Method.Delete
        );

        return await _client.ExecuteAsync(request);
    }
}
