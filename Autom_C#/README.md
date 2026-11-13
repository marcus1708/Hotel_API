# RecoveryNotificationAutomation

Projeto de automação de testes de API para a **Hotel API**, desenvolvido
em C# com RestSharp, NUnit 5 e Allure Report.

## 1. Pré-requisitos

-   Windows
-   .NET SDK 11 (ambiente utilizado: `11.0.100`)
-   Node.js e npm, para instalar o Allure Report CLI
-   Hotel API em execução localmente na porta `3333`
-   Acesso ao NuGet para restaurar os pacotes

Verifique as instalações:

``` cmd
dotnet --version
node --version
npm --version
```

## 2. Criar o projeto (caso ainda não exista)

``` cmd
dotnet new console -n RecoveryNotificationAutomation
cd RecoveryNotificationAutomation
```

Se o projeto já existe, entre na pasta que contém
`RecoveryNotificationAutomation.csproj`.

## 3. Instalar as bibliotecas

Execute os comandos na pasta do projeto:

``` cmd
dotnet add package RestSharp
dotnet add package NUnit
dotnet add package NUnit3TestAdapter
dotnet add package Microsoft.NET.Test.Sdk
dotnet add package Allure.NUnit
```

Confira os pacotes instalados:

``` cmd
dotnet list package
```

Versões observadas durante a construção deste projeto:

  Pacote                                              Versão observada
  ------------------------ -------------------------------------------
  RestSharp                                                    114.1.0
  NUnit                                                          5.0.0
  NUnit3TestAdapter                                              6.3.1
  Microsoft.NET.Test.Sdk                                       18.12.0
  Allure.NUnit               Versão resolvida pelo NuGet na instalação

As versões podem mudar se os pacotes forem instalados novamente sem
fixar uma versão.

## 4. Estrutura do projeto

``` text
RecoveryNotificationAutomation/
├── Models/
│   └── UsuarioResponse.cs
├── Services/
│   └── UsuarioService.cs
├── Tests/
│   └── UsuarioTests.cs
├── allureConfig.json
├── Program.cs
└── RecoveryNotificationAutomation.csproj
```

Os diretórios `allure-results` e `allure-report` são gerados durante a
execução e a criação do relatório.

### Responsabilidade dos arquivos

-   `Models/UsuarioResponse.cs`: modelo para desserializar a resposta de
    cadastro e capturar o `_id`.
-   `Services/UsuarioService.cs`: centraliza as chamadas HTTP da API.
-   `Tests/UsuarioTests.cs`: contém os testes NUnit do CRUD.
-   `Program.cs`: ponto de entrada do projeto. Os testes são executados
    por `dotnet test`, não por `dotnet run`.

## 5. Configurar a URL da Hotel API

O `UsuarioService` utiliza a URL base:

``` text
http://localhost:3333
```

Confirme que a Hotel API está iniciada nessa porta antes de executar os
testes. Se a API estiver em outra porta, ajuste a URL base no
`UsuarioService.cs`.

Operações utilizadas no fluxo:

  Operação                 Método HTTP   Finalidade
  ------------------------ ------------- --------------------------------
  Cadastro                 POST          Cria usuário e captura o `_id`
  Consulta                 GET           Consulta usuário pelo ID
  Atualização              PUT           Atualiza os dados do usuário
  Atualização parcial      PATCH         Atualiza o telefone
  Exclusão                 DELETE        Exclui o usuário
  Consulta após exclusão   GET           Confirma resposta HTTP 404

Os endpoints e os corpos das requisições devem corresponder às rotas
implementadas na Hotel API e aos métodos existentes em
`UsuarioService.cs`.

## 6. Configurar o Allure NUnit

### 6.1. Atributo na classe de testes

No arquivo `Tests/UsuarioTests.cs`, importe o namespace e aplique
`[AllureNUnit]` à fixture:

``` csharp
using Allure.NUnit;
using NUnit.Framework;

[TestFixture]
[AllureNUnit]
[NonParallelizable]
public class UsuarioTests
{
    // Testes
}
```

### 6.2. Criar allureConfig.json

Crie `allureConfig.json` na raiz do projeto:

``` json
{
  "allure": {
    "directory": "../../../allure-results"
  }
}
```

O caminho é relativo ao diretório de saída do assembly. Neste projeto, a
saída observada é `bin/Debug/net11.0`; subir três níveis aponta para a
raiz do projeto. Assim, os resultados ficam em `allure-results` na raiz,
em vez de ficarem dentro de `bin`.

### 6.3. Copiar a configuração para a pasta de saída

Abra `RecoveryNotificationAutomation.csproj` e adicione este grupo de
itens dentro do elemento `<Project>`:

``` xml
<ItemGroup>
  <None Update="allureConfig.json">
    <CopyToOutputDirectory>PreserveNewest</CopyToOutputDirectory>
  </None>
</ItemGroup>
```

Se já existir um `<ItemGroup>` para arquivos, pode incluir o item `None`
nele. Não duplique entradas desnecessariamente.

## 7. Instalar o Allure Report CLI

O Allure Report CLI é separado do pacote NuGet `Allure.NUnit`.

Com Node.js e npm instalados, execute:

``` cmd
npm install -g allure
```

Confira se o comando está disponível:

``` cmd
allure --version
```

Se o Windows não reconhecer `allure`, confira se o diretório global de
executáveis do npm está no `PATH` e abra um novo terminal.

## 8. Executar os testes

1.  Inicie a Hotel API e confirme que está ouvindo em `localhost:3333`.
2.  Abra o CMD na pasta que contém
    `RecoveryNotificationAutomation.csproj`.
3.  Execute:

``` cmd
dotnet test
```

O NUnit Adapter descobre e executa os testes. A integração Allure grava
arquivos JSON e, quando houver, anexos no diretório configurado.

No fluxo CRUD sequencial, os testes compartilham o `_id` capturado no
cadastro. As dependências são declaradas com
`[DependsOnTest(nameof(NomeDoTesteAnterior))]`. Se um teste predecessor
falhar, os testes dependentes podem não ser executados.

## 9. Conferir os arquivos de resultado

Com a configuração acima, a pasta esperada é:

``` text
RecoveryNotificationAutomation/
└── allure-results/
    ├── <uuid>-result.json
    ├── <uuid>-container.json
    └── ...
```

No CMD, confira:

``` cmd
dir allure-results
```

Para procurar arquivos de resultado em todo o projeto:

``` cmd
dir /s /b *-result.json
```

Se os arquivos ainda aparecerem em `bin\Debug\net11.0\allure-results`,
confira se `allureConfig.json` foi copiado para `bin\Debug\net11.0` e se
o caminho `../../../allure-results` está correto.

## 10. Gerar e abrir o Allure Report

Depois de executar `dotnet test` e confirmar que existem arquivos em
`allure-results`, gere o relatório:

``` cmd
allure generate allure-results --clean -o allure-report
```

Abra o relatório no navegador:

``` cmd
allure open allure-report
```

Também é possível gerar e abrir um relatório temporário diretamente a
partir dos resultados:

``` cmd
allure serve allure-results
```

O relatório apresenta os resultados coletados pelo adaptador. Se mostrar
zero testes, confira se o comando `allure generate` recebeu o diretório
que realmente contém os arquivos `*-result.json`.

## 11. Fluxo completo de execução

Sempre que quiser executar a automação e abrir um relatório atualizado:

``` cmd
dotnet test
allure generate allure-results --clean -o allure-report
allure open allure-report
```

Execute os comandos na raiz do projeto. A Hotel API precisa estar ativa
antes do primeiro comando.

## 12. Solução de problemas

### Erro de conexão recusada em localhost:3333

-   Confirme que a Hotel API está em execução.
-   Confirme a porta exibida pelo servidor.
-   Confira a URL base no `UsuarioService.cs`.

### Namespace RestSharp não encontrado

Execute:

``` cmd
dotnet restore
dotnet list package
```

Se RestSharp não estiver listado:

``` cmd
dotnet add package RestSharp
```

### Allure Report mostra zero test cases

-   Verifique se `[AllureNUnit]` está aplicado à classe de testes.
-   Verifique se `Allure.NUnit` está instalado.
-   Execute `dotnet test` novamente.
-   Localize os arquivos `*-result.json` com `dir /s /b *-result.json`.
-   Passe ao `allure generate` o caminho exato da pasta que contém esses
    arquivos.

### `Get-ChildItem` não é reconhecido

Esse é um comando do PowerShell. No CMD, use:

``` cmd
dir /s /b *-result.json
```

## Referências oficiais

-   Allure Report --- NUnit: https://allurereport.org/docs/nunit/
-   Allure Report --- configuração NUnit:
    https://allurereport.org/docs/nunit-configuration/
-   NuGet --- Allure.NUnit: https://www.nuget.org/packages/Allure.NUnit/
-   NuGet --- RestSharp: https://www.nuget.org/packages/RestSharp/
-   Microsoft --- `dotnet test`:
    https://learn.microsoft.com/dotnet/core/tools/dotnet-test
