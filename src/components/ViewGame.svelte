<script>
    import {Game} from '../lib/game'
    import { onMount } from 'svelte';
    import {push, pop, replace} from 'svelte-spa-router'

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
    }

    function goBack(){
        push('/pickgame/' + params.gameid.substring(0, 2));
    }

    async function startGame() {
        let data = await Game.getData(params.gameid);
        let elDescription = document.getElementById('description');
        Game.setElDescription(elDescription);
        console.log('Called async' , data);
        let elGame = document.getElementById('game');
        Game.createElements(elGame, data);
        Game.createSound(data);
    }

</script>
<div class="main_container">
    <div id="game"></div>
    <div class="footer">
        <div id="footer__image" class="footer__image-silent"></div>
        <div id="description" class="footer__description"></div>
        <button class="footer__refresh-button" on:click="{refresh}"></button>
        <button class="footer__back-button" on:click="{goBack}"></button>
        <div class="cardTooltip" id="tooltip" style="display: none;"></div>
    </div>
</div>