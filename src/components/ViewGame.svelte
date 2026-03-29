<script>
    import {Game} from '../lib/game'
    import { onMount } from 'svelte';
    import {push, pop, replace} from 'svelte-spa-router'
    import {scores} from '../lib/stores'

    export let params = {};

    onMount(async () => {
        if(!params.gametype){
            
        }
		startGame();
	});

    function refresh(){
        console.log('refresh clicked')
        let elGame = document.getElementById('game');
        Game.refresh(elGame);
        Game.resetScore();
    }

    function goBack(){
        push('/pickgame/' + params.gameid.substring(0, 2));
        Game.resetScore();
    }

    function goForward(){
        push('/listen/' + params.gameid);
        Game.resetScore();
    }

    async function startGame() {
        Game.data = await Game.getData(params.gameid);
        //let elDescription = document.getElementById('description');
        //Game.setElDescription(elDescription);
        console.log('Called async' , Game.data);
        let elGame = document.getElementById('game');
        Game.createElements(elGame);
        Game.createSound();
    }

</script>
<div class="main_container">
    <div id="score">
        {#each $scores as p}
            <div id={p.name} class={p.cls} style="background-color: {p.name}; color: {p.fontColor}">{p.score}</div> 
        {/each}
    </div>
    <div id="game"></div>
    <div class="footer">
        <!--<div id="footer__image" class="footer__image-silent"></div>
        <div id="description" class="footer__description"></div>-->
        <button class="footer__back-button" on:click="{goBack}"></button>
        <button class="footer__refresh-button" on:click="{refresh}"></button>
        <button class="footer__forward-button" on:click="{goForward}"></button>
        <div class="cardTooltip" id="tooltip" style="display: none;"></div>
    </div>
</div>