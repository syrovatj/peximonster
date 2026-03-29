<script>
    import { Game } from '../lib/game'
    import { onMount } from 'svelte';
    import { push, pop, replace } from 'svelte-spa-router'
    import { scores } from '../lib/stores'

    export let params = {};

    onMount(async () => {
            startGame();
	});

    function goBack(){
        push('/pickgame/' + params.gameid.substring(0, 2));
    }

    function replaySound(){
        Game.playSound();
    }

    async function startGame() {
        if(!Game.data){
            Game.data = await Game.getData(params.gameid);
            Game.createSound();
        }
        let elDescription = document.getElementById('description');
        Game.setElDescription(elDescription);
        console.log('Called async' , Game.data);
        let elGame = document.getElementById('game-listen');
        Game.elGame = elGame;
        Game.createElementsListen(elGame);
        Game.resetScore();
    }

</script>
<div class="main_container">
    <div id="score">
        {#each $scores as p}
            <div id={p.name} class={p.cls} style="background-color: {p.name}; color: {p.fontColor}">{p.score}</div> 
        {/each}
    </div>
    <div class="control-bar">
        <button class="control-bar__replay-btn" on:click="{replaySound}"></button>
    </div>

    <div id="game-listen">
    </div>
    <div class="footer">
        <!--<div id="footer__image" class="footer__image-silent"></div>
        <div id="description" class="footer__description"></div>-->
        <button class="footer__back-button" on:click="{goBack}"></button>
        <button class="footer__refresh-button" on:click="{startGame}"></button>
        <div class="cardTooltip" id="tooltip" style="display: none;"></div>
    </div>
</div>