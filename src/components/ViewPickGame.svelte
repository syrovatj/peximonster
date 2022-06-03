<script>
    import { onMount } from 'svelte';
    import {push, pop, replace} from 'svelte-spa-router'

    export let params = {};
    let games = [];
    

    onMount(async () => {
		getSets(params.lang);
	});

    async function getSets(lang) {
        fetch("./data/"+ lang +".json?v=100" /*, options */)
        .then((response) => response.json())
        .then((data) => {
            console.log(data);
            games = data;
        })
        .catch((error) => {
            console.warn(error);
        });
    }
    function goBack(){
        push('/picklanguage');
    }
</script>
<div class="main_container">
    <div class="content" id="game">
        {#each games as g}
            <div class="section-item" on:click="{() => push('/game/' + g.id)}">
                <img class="section-item_img" data-gameid="{g.id}" src="{g.img}" alt="{g.name}">
                {g.name}
            </div>
        {/each}
    </div>

    <div class="footer">
        <div id="footer__image" class="footer__image-silent"></div>
        <div id="description" class="footer__description"></div>
        <button class="footer__back-button" on:click="{goBack}"></button>
    </div>
</div>