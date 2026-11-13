
using NUnit.Framework;
using System.Text.Json;
using Allure.NUnit;

[TestFixture]
[AllureNUnit]
[NonParallelizable]
public class UsuarioTests
{
    private UsuarioService _usuarioService = null!;

    private static string? _usuarioId;

    private static readonly string Email =
        $"teste{DateTime.UtcNow:yyyyMMddHHmmssfff}@email.com";

    [SetUp]
    public void Setup()
    {
        _usuarioService = new UsuarioService();
    }

    // ======================================
    // TESTE 1 - POST
    // ======================================

    [Test]
    public async Task Cadastrar_Usuario()
    {
        var novoUsuario = new
        {
            nome = "Usuario NUnit",
            email = Email,
            senha = "Teste@123456",
            telefone = "11999999999"
        };

        var response = await _usuarioService.CriarUsuario(novoUsuario);

        Assert.That((int)response.StatusCode, Is.EqualTo(201));
        Assert.That(response.Content, Is.Not.Null.And.Not.Empty);

        var usuario = JsonSerializer.Deserialize<UsuarioResponse>(
            response.Content!
        );

        Assert.That(usuario, Is.Not.Null);
        Assert.That(usuario!.Id, Is.Not.Null.And.Not.Empty);

        _usuarioId = usuario.Id;

        Console.WriteLine($"ID armazenado: {_usuarioId}");
        Console.WriteLine("Usuário cadastrado.");
    }

    // ======================================
    // TESTE 2 - GET
    // ======================================

    [Test, DependsOnTest(nameof(Cadastrar_Usuario))]
    public async Task Consulta_Usuario()
    {
        Assert.That(_usuarioId, Is.Not.Null.And.Not.Empty);

        var response = await _usuarioService.BuscarUsuario(_usuarioId!);

        Assert.That((int)response.StatusCode, Is.EqualTo(200));
        Assert.That(response.Content, Is.Not.Null.And.Not.Empty);

        using var json = JsonDocument.Parse(response.Content!);

        var nome = json.RootElement
            .GetProperty("usuario")
            .GetProperty("nome")
            .GetString();

        Assert.That(nome, Is.EqualTo("Usuario NUnit"));

        Console.WriteLine("Usuário encontrado.");
    }

    // ======================================
    // TESTE 3 - PUT
    // ======================================

    [Test, DependsOnTest(nameof(Consulta_Usuario))]
    public async Task Atlz_Usuario()
    {
        var dadosAtualizacao = new
        {
            nome = "Usuario NUnit Atualizado",
            email = Email
        };

        var response = await _usuarioService.AtualizarUsuario(
            _usuarioId!,
            dadosAtualizacao
        );

        Assert.That((int)response.StatusCode, Is.EqualTo(200));
        Assert.That(response.Content, Is.Not.Null.And.Not.Empty);

        Console.WriteLine("PUT executado.");

        // GET para validar a persistência
        var consulta = await _usuarioService.BuscarUsuario(_usuarioId!);

        Assert.That((int)consulta.StatusCode, Is.EqualTo(200));
        Assert.That(consulta.Content, Is.Not.Null.And.Not.Empty);

        using var json = JsonDocument.Parse(consulta.Content!);

        var nomePersistido = json.RootElement
            .GetProperty("usuario")
            .GetProperty("nome")
            .GetString();

        Assert.That(
            nomePersistido,
            Is.EqualTo("Usuario NUnit Atualizado")
        );

        Console.WriteLine("Nome atualizado e persistido.");
    }

    // ======================================
    // TESTE 4 - PATCH
    // ======================================

    [Test, DependsOnTest(nameof(Atlz_Usuario))]
    public async Task Atlz_Telefone()
    {
        var dadosParciais = new
        {
            telefone = "11988887777"
        };

        var response = await _usuarioService.AtualizarParcialmente(
            _usuarioId!,
            dadosParciais
        );

        Assert.That((int)response.StatusCode, Is.EqualTo(200));
        Assert.That(response.Content, Is.Not.Null.And.Not.Empty);

        Console.WriteLine("PATCH executado.");

        // GET para validar a persistência
        var consulta = await _usuarioService.BuscarUsuario(_usuarioId!);

        Assert.That((int)consulta.StatusCode, Is.EqualTo(200));
        Assert.That(consulta.Content, Is.Not.Null.And.Not.Empty);

        using var json = JsonDocument.Parse(consulta.Content!);

        var telefonePersistido = json.RootElement
            .GetProperty("usuario")
            .GetProperty("telefone")
            .GetString();

        Assert.That(
            telefonePersistido,
            Is.EqualTo("11988887777")
        );

        Console.WriteLine("Telefone atualizado e persistido.");
    }

    // ======================================
    // TESTE 5 - DELETE
    // ======================================

    [Test, DependsOnTest(nameof(Atlz_Telefone))]
    public async Task Excluir_Usuario()
    {
        var response = await _usuarioService.ExcluirUsuario(_usuarioId!);

        Assert.That((int)response.StatusCode, Is.EqualTo(200));

        Console.WriteLine("Usuário excluído.");
    }

    // ======================================
    // TESTE 6 - GET APÓS EXCLUSÃO
    // ======================================

    [Test, DependsOnTest(nameof(Excluir_Usuario))]
    public async Task NaoConsulta_UsuarioExcluido()
    {
        var response = await _usuarioService.BuscarUsuario(_usuarioId!);

        Assert.That((int)response.StatusCode, Is.EqualTo(404));

        Console.WriteLine("Usuário não encontrado após exclusão.");
    }
}
