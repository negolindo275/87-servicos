/* Guarda de sessão das páginas internas.

   As páginas /crm, /admin e /ponto já são barradas na portaria do edge antes de
   serem entregues, mas uma sessão pode expirar com a aba aberta. Este arquivo
   embrulha o fetch: quando uma API responde que falta login (o corpo traz o
   caminho da página de acesso), a pessoa é levada para lá com o endereço atual
   guardado como destino, em vez de ver um erro sem explicação.

   Só reage ao bloqueio de sessão: um 401 de PIN errado no ponto, por exemplo,
   continua chegando normalmente na tela que fez o pedido. */
(function () {
    'use strict';

    var original = window.fetch.bind(window);
    var saindo = false;

    function paraAcesso() {
        if (saindo) return;
        saindo = true;
        var destino = location.pathname.replace(/\.html$/, '');
        location.replace('/acesso?destino=' + encodeURIComponent(destino));
    }

    window.fetch = function (recurso, opcoes) {
        return original(recurso, opcoes).then(function (resposta) {
            if (resposta.status !== 401 && resposta.status !== 403) return resposta;

            // A resposta original segue intacta para quem pediu; a cópia é só
            // para descobrir se o bloqueio foi de sessão.
            return resposta
                .clone()
                .json()
                .then(function (corpo) {
                    if (corpo && corpo.login === '/acesso') paraAcesso();
                    return resposta;
                })
                .catch(function () { return resposta; });
        });
    };
})();
